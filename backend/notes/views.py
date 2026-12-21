from allauth.account.forms import LoginForm, SignupForm
from allauth.account.internal.flows.logout import logout as account_logout
from allauth.account.internal.flows.signup import complete_signup
from allauth.core.internal.ratelimit import consume as consume_rate
from django.db import transaction
from django.db.models import Prefetch, Q
from django.views.decorators.csrf import ensure_csrf_cookie
from rest_framework.authentication import SessionAuthentication
from rest_framework.decorators import api_view, permission_classes, renderer_classes
from rest_framework.renderers import JSONRenderer
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response

from notes.board import check_deferred_constraints, reject_unknown, replace_board, require_version
from notes.models import Card, Note, NoteColumn
from notes.organize import ProviderError, ProviderTimeout, allow_request, current_provider, suggest_board


class NotePagination(PageNumberPagination):
    page_size = 20


class NullJSONRenderer(JSONRenderer):
    def render(self, data, accepted_media_type=None, renderer_context=None):
        if data is None:
            return b"null"
        return super().render(data, accepted_media_type, renderer_context)


def app_error(status, detail):
    return Response({"code": status, "detail": detail}, status=status)


def enforce_csrf(request):
    """Anonymous API views are CSRF-exempt in DRF, so signup and login check explicitly."""
    try:
        SessionAuthentication().enforce_csrf(request)
    except PermissionDenied:
        return app_error(403, "CSRF verification failed.")
    return None


def public_user(user):
    return {"id": user.id, "username": user.username}


def _rate_limited(request, action):
    usage = consume_rate(request, app="allauth.account", action=action)
    return usage is None


def _signup_errors(form):
    errors = {}
    if form.errors.get("username"):
        errors["username"] = [str(item) for item in form.errors["username"]]
    password_errors = [str(item) for item in form.errors.get("password1", [])]
    password_errors += [str(item) for item in form.errors.get("password2", [])]
    if password_errors:
        errors["password"] = password_errors
    if form.errors.get("__all__"):
        errors["non_field_errors"] = [str(item) for item in form.errors["__all__"]]
    if not errors:
        errors["non_field_errors"] = ["Could not create the account."]
    return errors


def note_queryset(user):
    cards = Card.objects.order_by("position", "id")
    columns = NoteColumn.objects.order_by("position", "id").prefetch_related(
        Prefetch("cards", queryset=cards)
    )
    return Note.objects.filter(owner=user).prefetch_related(Prefetch("columns", queryset=columns))


def note_payload(note):
    columns = []
    for column in note.columns.all():
        columns.append(
            {
                "id": column.id,
                "name": column.name,
                "position": column.position,
                "cards": [
                    {"id": card.id, "text": card.text, "position": card.position}
                    for card in column.cards.all()
                ],
            }
        )
    return {
        "id": note.id,
        "title": note.title,
        "body": note.body,
        "version": note.version,
        "created_at": note.created_at,
        "updated_at": note.updated_at,
        "columns": columns,
    }


def summary_payload(note):
    return {
        "id": note.id,
        "title": note.title,
        "updated_at": note.updated_at,
        "excerpt": note.body[:140],
    }


def board_snapshot(note):
    return [
        {
            "id": column.id,
            "name": column.name,
            "cards": [{"id": card.id, "text": card.text} for card in column.cards.all()],
        }
        for column in note.columns.all()
    ]


def _string_field(data, name, *, required=False, max_length=None):
    if name not in data:
        if required:
            raise ValidationError({name: ["This field is required."]})
        return None
    value = data[name]
    if not isinstance(value, str):
        raise ValidationError({name: ["Must be a string."]})
    if max_length is not None and len(value) > max_length:
        raise ValidationError({name: [f"Keep this to {max_length} characters."]})
    return value


def _object(data):
    if not isinstance(data, dict):
        raise ValidationError({"non_field_errors": ["Expected an object."]})
    return data


@api_view(["GET"])
@permission_classes([AllowAny])
@renderer_classes([NullJSONRenderer])
@ensure_csrf_cookie
def session_view(request):
    if request.user.is_authenticated:
        return Response(public_user(request.user))
    return Response(None)


@api_view(["POST"])
@permission_classes([AllowAny])
def signup_view(request):
    rejected = enforce_csrf(request)
    if rejected is not None:
        return rejected
    data = _object(request.data)
    reject_unknown(data, {"username", "password"})
    username = data.get("username", "")
    password = data.get("password", "")
    if not isinstance(username, str) or not isinstance(password, str):
        raise ValidationError({"non_field_errors": ["Username and password must be strings."]})
    if _rate_limited(request, "signup"):
        return app_error(429, "Too many requests. Please try again later.")
    form = SignupForm(data={"username": username, "password1": password})
    if not form.is_valid():
        return Response(_signup_errors(form), status=400)
    user = form.save(request)
    # complete_signup starts the session and returns a redirect. This API returns JSON.
    complete_signup(request, user=user)
    return Response(public_user(user), status=201)


@api_view(["POST"])
@permission_classes([AllowAny])
def login_view(request):
    rejected = enforce_csrf(request)
    if rejected is not None:
        return rejected
    data = _object(request.data)
    reject_unknown(data, {"username", "password"})
    username = data.get("username", "")
    password = data.get("password", "")
    if not isinstance(username, str) or not isinstance(password, str):
        return app_error(400, "Invalid username or password")
    # A spent limit uses the same body as a bad password, so it does not reveal which usernames exist.
    if _rate_limited(request, "login"):
        return app_error(400, "Invalid username or password")
    form = LoginForm(request=request, data={"login": username, "password": password})
    if not form.is_valid() or form.user is None:
        return app_error(400, "Invalid username or password")
    form.login(request)
    return Response(public_user(form.user))


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def logout_view(request):
    account_logout(request, show_message=False)
    return Response(status=204)


@api_view(["GET", "POST"])
def notes_view(request):
    if request.method == "GET":
        notes = Note.objects.filter(owner=request.user).order_by("-updated_at", "id")
        term = request.query_params.get("q", "")
        if isinstance(term, str) and term.strip():
            term = term.strip()
            notes = notes.filter(Q(title__icontains=term) | Q(body__icontains=term))
        paginator = NotePagination()
        page = paginator.paginate_queryset(notes, request)
        return paginator.get_paginated_response([summary_payload(note) for note in page])

    data = _object(request.data)
    reject_unknown(data, {"title", "body"})
    title = _string_field(data, "title", max_length=255)
    body = _string_field(data, "body")
    note = Note.objects.create(
        owner=request.user,
        title="" if title is None else title,
        body="" if body is None else body,
    )
    note = note_queryset(request.user).get(pk=note.pk)
    return Response(note_payload(note), status=201)


@api_view(["GET", "PATCH", "DELETE"])
def note_detail_view(request, note_id):
    if request.method == "GET":
        return Response(note_payload(_owned_or_404(request.user, note_id)))
    if request.method == "DELETE":
        _owned_or_404(request.user, note_id).delete()
        return Response(status=204)
    return _save_note(request, note_id, mode="patch")


@api_view(["PUT"])
def board_view(request, note_id):
    return _save_note(request, note_id, mode="board")


@api_view(["POST"])
def organize_view(request, note_id):
    data = _object(request.data)
    reject_unknown(data, {"version"})
    version = require_version(data)
    with transaction.atomic():
        note = _locked_or_404(request.user, note_id)
        if note.version != version:
            return app_error(409, "Note changed")
        if not note.body.strip():
            return app_error(400, "Add some text first")
        snapshot = {
            "version": note.version,
            "body": note.body,
            "columns": board_snapshot(note),
        }
    if not allow_request(request.user.pk):
        return app_error(429, "Too many organize requests.")
    try:
        columns = suggest_board(snapshot["body"], snapshot["columns"], current_provider())
    except ProviderTimeout:
        return app_error(504, "The organizer timed out.")
    except ProviderError:
        return app_error(502, "The organizer response could not be used.")
    return Response({"version": snapshot["version"], "columns": columns})


def _owned_or_404(user, note_id):
    try:
        return note_queryset(user).get(pk=note_id)
    except Note.DoesNotExist:
        from rest_framework.exceptions import NotFound

        raise NotFound() from None


def _locked_or_404(user, note_id):
    try:
        return (
            Note.objects.select_for_update()
            .prefetch_related(
                Prefetch(
                    "columns",
                    queryset=NoteColumn.objects.order_by("position", "id").prefetch_related(
                        Prefetch("cards", queryset=Card.objects.order_by("position", "id"))
                    ),
                )
            )
            .get(owner=user, pk=note_id)
        )
    except Note.DoesNotExist:
        from rest_framework.exceptions import NotFound

        raise NotFound() from None


def _save_note(request, note_id, mode):
    data = _object(request.data)
    if mode == "patch":
        reject_unknown(data, {"version", "title", "body"})
        title = _string_field(data, "title", max_length=255)
        body = _string_field(data, "body")
        columns = None
    else:
        reject_unknown(data, {"version", "columns"})
        if "columns" not in data:
            raise ValidationError({"columns": ["This field is required."]})
        columns = data["columns"]
        title = None
        body = None
    version = require_version(data)

    with transaction.atomic():
        note = _locked_or_404(request.user, note_id)
        if note.version != version:
            return app_error(409, "Note changed")
        if mode == "patch":
            if title is not None:
                note.title = title
            if body is not None:
                note.body = body
        else:
            replace_board(note, columns)
        note.version += 1
        note.save()
        check_deferred_constraints()
        saved = note_queryset(request.user).get(pk=note.pk)
        payload = note_payload(saved)
    return Response(payload)
