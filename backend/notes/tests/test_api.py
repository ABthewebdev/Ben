from django.contrib.auth.models import User
from django.core.cache import cache
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from notes.models import Card, Note, NoteColumn

PASSWORD = "NoteApp-pass-19"


class ApiClientHelper:
    def __init__(self):
        self.client = APIClient(enforce_csrf_checks=True)
        self.refresh_csrf()

    def refresh_csrf(self):
        response = self.client.get("/api/auth/session/")
        self.token = self.client.cookies["csrftoken"].value
        return response

    def send(self, method, url, data=None, token=True):
        kwargs = {"format": "json"}
        if token:
            kwargs["HTTP_X_CSRFTOKEN"] = self.token
        response = getattr(self.client, method)(url, data, **kwargs)
        if "csrftoken" in self.client.cookies:
            self.token = self.client.cookies["csrftoken"].value
        return response


class ContractTests(TestCase):
    def setUp(self):
        cache.clear()
        self.alice = ApiClientHelper()
        self.bob = ApiClientHelper()

    def sign_up(self, client, username):
        response = client.send("post", "/api/auth/signup/", {"username": username, "password": PASSWORD})
        self.assertEqual(response.status_code, 201, response.content)
        self.assertEqual(response.data["username"], username)
        self.assertNotIn("password", response.data)
        return response.data

    def test_signup_login_logout_and_csrf(self):
        anonymous = self.alice.refresh_csrf()
        self.assertEqual(anonymous.status_code, 200)
        self.assertIsNone(anonymous.data)

        alice = self.sign_up(self.alice, "alice")
        self.assertEqual(self.alice.refresh_csrf().data, alice)
        duplicate = self.alice.send(
            "post",
            "/api/auth/signup/",
            {"username": "alice", "password": PASSWORD},
        )
        self.assertEqual(duplicate.status_code, 400)
        self.assertIn("username", duplicate.data)
        self.assertEqual(User.objects.filter(username="alice").count(), 1)

        self.assertEqual(self.alice.send("post", "/api/auth/logout/").status_code, 204)
        self.assertIsNone(self.alice.refresh_csrf().data)
        wrong = self.alice.send(
            "post",
            "/api/auth/login/",
            {"username": "alice", "password": "wrong-password"},
        )
        self.assertEqual(wrong.status_code, 400)
        self.assertEqual(wrong.data, {"code": 400, "detail": "Invalid username or password"})
        self.assertIsNone(self.alice.refresh_csrf().data)

        logged_in = self.alice.send(
            "post",
            "/api/auth/login/",
            {"username": "alice", "password": PASSWORD},
        )
        self.assertEqual(logged_in.status_code, 200)
        self.assertEqual(logged_in.data["username"], "alice")
        self.alice.send("post", "/api/auth/logout/")
        denied = self.alice.client.get("/api/notes/")
        self.assertEqual(denied.status_code, 403)
        self.assertEqual(str(denied.data["detail"]), "Authentication credentials were not provided.")

        bare = APIClient(enforce_csrf_checks=True)
        missing_csrf = bare.post(
            "/api/auth/signup/",
            {"username": "cara", "password": PASSWORD},
            format="json",
        )
        self.assertEqual(missing_csrf.status_code, 403)
        self.assertEqual(missing_csrf.json()["code"], 403)

    def test_private_note_crud_and_search(self):
        self.sign_up(self.alice, "alice")
        self.sign_up(self.bob, "bob")
        created = self.alice.send(
            "post",
            "/api/notes/",
            {"title": "  Errands  ", "body": "Buy oats; call Sam"},
        )
        self.assertEqual(created.status_code, 201, created.content)
        note = created.data
        self.assertEqual(note["title"], "  Errands  ")
        self.assertEqual(note["body"], "Buy oats; call Sam")
        self.assertEqual(note["version"], 1)
        self.assertEqual(note["columns"], [])
        note_id = note["id"]

        detail = self.alice.client.get(f"/api/notes/{note_id}/")
        self.assertEqual(detail.status_code, 200)
        self.assertEqual(detail.data["body"], "Buy oats; call Sam")
        found = self.alice.client.get("/api/notes/?q=OATS")
        self.assertEqual(found.status_code, 200)
        self.assertEqual(found.data["count"], 1)
        self.assertEqual(found.data["results"][0]["excerpt"], "Buy oats; call Sam")
        missing = self.alice.client.get("/api/notes/?q=missing")
        self.assertEqual(missing.data["count"], 0)

        for method, url, payload in (
            ("get", f"/api/notes/{note_id}/", None),
            ("patch", f"/api/notes/{note_id}/", {"version": 1, "title": "Stolen"}),
            ("delete", f"/api/notes/{note_id}/", None),
            ("post", f"/api/notes/{note_id}/organize/", {"version": 1}),
            ("put", f"/api/notes/{note_id}/board/", {"version": 1, "columns": []}),
        ):
            response = self.bob.send(method, url, payload)
            self.assertEqual(response.status_code, 404, response.content)
        bob_list = self.bob.client.get("/api/notes/?q=oats")
        self.assertEqual(bob_list.data["count"], 0)
        self.assertEqual(Note.objects.get(pk=note_id).body, "Buy oats; call Sam")
        self.assertEqual(Note.objects.get(pk=note_id).version, 1)

        patched = self.alice.send(
            "patch",
            f"/api/notes/{note_id}/",
            {"version": 1, "title": "Weekend"},
        )
        self.assertEqual(patched.status_code, 200, patched.content)
        self.assertEqual(patched.data["version"], 2)
        self.assertEqual(patched.data["title"], "Weekend")
        self.assertEqual(patched.data["body"], "Buy oats; call Sam")
        stale = self.alice.send(
            "patch",
            f"/api/notes/{note_id}/",
            {"version": 1, "body": "changed"},
        )
        self.assertEqual(stale.status_code, 409)
        self.assertEqual(stale.data["detail"], "Note changed")
        self.assertEqual(Note.objects.get(pk=note_id).body, "Buy oats; call Sam")

        only_version = self.alice.send("patch", f"/api/notes/{note_id}/", {"version": 2})
        self.assertEqual(only_version.status_code, 200, only_version.content)
        self.assertEqual(only_version.data["version"], 3)

    def test_manual_board_edits_roll_back_and_cascade(self):
        self.sign_up(self.alice, "alice")
        self.sign_up(self.bob, "bob")
        note_id = self.alice.send(
            "post",
            "/api/notes/",
            {"title": "Errands", "body": "Buy oats; call Sam"},
        ).data["id"]
        self.alice.send("patch", f"/api/notes/{note_id}/", {"version": 1, "title": "Weekend"})
        saved = self.alice.send(
            "put",
            f"/api/notes/{note_id}/board/",
            {
                "version": 2,
                "columns": [
                    {"name": "  Shopping  ", "cards": [{"text": " Buy oats "}]},
                    {"name": "Calls", "cards": [{"text": "Call Sam"}]},
                ],
            },
        )
        self.assertEqual(saved.status_code, 200, saved.content)
        self.assertEqual(saved.data["version"], 3)
        self.assertEqual(saved.data["body"], "Buy oats; call Sam")
        self.assertEqual(saved.data["columns"][0]["name"], "Shopping")
        self.assertEqual(saved.data["columns"][0]["position"], 0)
        self.assertEqual(saved.data["columns"][1]["position"], 1)
        shopping, calls = saved.data["columns"]
        oats, sam = shopping["cards"][0], calls["cards"][0]

        reordered = self.alice.send(
            "put",
            f"/api/notes/{note_id}/board/",
            {
                "version": 3,
                "columns": [
                    {"id": calls["id"], "name": "Calls", "cards": [{"id": sam["id"], "text": "Call Sam"}]},
                    {"id": shopping["id"], "name": "Shopping", "cards": [{"id": oats["id"], "text": "Buy oats"}]},
                ],
            },
        )
        self.assertEqual(reordered.status_code, 200, reordered.content)
        self.assertEqual(reordered.data["version"], 4)
        self.assertEqual([column["id"] for column in reordered.data["columns"]], [calls["id"], shopping["id"]])
        self.assertEqual(reordered.data["columns"][0]["position"], 0)

        moved = self.alice.send(
            "put",
            f"/api/notes/{note_id}/board/",
            {
                "version": 4,
                "columns": [
                    {
                        "id": calls["id"],
                        "name": "Calls",
                        "cards": [
                            {"id": sam["id"], "text": "Call Sam"},
                            {"id": oats["id"], "text": "Buy oats"},
                        ],
                    }
                ],
            },
        )
        self.assertEqual(moved.status_code, 200, moved.content)
        self.assertEqual(moved.data["version"], 5)
        self.assertEqual(len(moved.data["columns"]), 1)
        self.assertEqual(
            [card["id"] for card in moved.data["columns"][0]["cards"]],
            [sam["id"], oats["id"]],
        )
        self.assertFalse(NoteColumn.objects.filter(pk=shopping["id"]).exists())

        cleared = self.alice.send(
            "put",
            f"/api/notes/{note_id}/board/",
            {"version": 5, "columns": []},
        )
        self.assertEqual(cleared.status_code, 200, cleared.content)
        self.assertEqual(cleared.data["version"], 6)
        self.assertEqual(cleared.data["columns"], [])
        self.assertEqual(cleared.data["body"], "Buy oats; call Sam")
        self.assertEqual(Card.objects.filter(column__note_id=note_id).count(), 0)

        other = self.alice.send("post", "/api/notes/", {"title": "Other", "body": "Keep"}).data
        other_board = self.alice.send(
            "put",
            f"/api/notes/{other['id']}/board/",
            {"version": 1, "columns": [{"name": "Keep", "cards": [{"text": "Keep"}]}]},
        ).data
        own_card = other_board["columns"][0]["cards"][0]["id"]
        bob_note = self.bob.send("post", "/api/notes/", {"body": "Secret"}).data
        bob_board = self.bob.send(
            "put",
            f"/api/notes/{bob_note['id']}/board/",
            {"version": 1, "columns": [{"name": "Bob", "cards": [{"text": "Secret"}]}]},
        ).data
        foreign_card = bob_board["columns"][0]["cards"][0]["id"]
        before = Note.objects.get(pk=other["id"])
        for payload in (
            {"version": 2, "columns": [{"id": other_board["columns"][0]["id"], "name": "Keep", "cards": [{"id": own_card, "text": "Keep"}, {"id": own_card, "text": "Again"}]}]},
            {"version": 2, "columns": [{"name": "Nope", "cards": [{"id": foreign_card, "text": "Secret"}]}]},
            {"version": 2, "columns": [{"name": "   ", "cards": [{"text": "Keep"}]}]},
            {"version": 2},
        ):
            rejected = self.alice.send("put", f"/api/notes/{other['id']}/board/", payload)
            self.assertEqual(rejected.status_code, 400, rejected.content)
            current = Note.objects.get(pk=other["id"])
            self.assertEqual(current.version, before.version)
            self.assertEqual(Card.objects.filter(column__note_id=other["id"]).count(), 1)

        disposable = self.alice.send("post", "/api/notes/", {"body": "gone"}).data["id"]
        self.alice.send(
            "put",
            f"/api/notes/{disposable}/board/",
            {"version": 1, "columns": [{"name": "Gone", "cards": [{"text": "Gone"}]}]},
        )
        deleted = self.alice.send("delete", f"/api/notes/{disposable}/")
        self.assertEqual(deleted.status_code, 204)
        self.assertFalse(Note.objects.filter(pk=disposable).exists())
        self.assertFalse(NoteColumn.objects.filter(note_id=disposable).exists())
        self.assertFalse(Card.objects.filter(column__note_id=disposable).exists())
        self.assertTrue(Note.objects.filter(pk=note_id).exists())

    def test_preview_discard_accept_and_stale_save(self):
        self.sign_up(self.alice, "alice")
        created = self.alice.send(
            "post",
            "/api/notes/",
            {"body": "Buy oats; call Sam"},
        )
        note_id = created.data["id"]
        preview = self.alice.send("post", f"/api/notes/{note_id}/organize/", {"version": 1})
        self.assertEqual(preview.status_code, 200, preview.content)
        self.assertEqual(preview.data["version"], 1)
        self.assertEqual(
            preview.data["columns"],
            [
                {"name": "Shopping", "cards": [{"text": "Buy oats"}]},
                {"name": "Calls", "cards": [{"text": "Call Sam"}]},
            ],
        )
        stored = Note.objects.get(pk=note_id)
        self.assertEqual(stored.version, 1)
        self.assertEqual(stored.columns.count(), 0)

        edited = preview.data["columns"]
        edited[0]["cards"][0]["text"] = "Buy milk"
        accepted = self.alice.send(
            "put",
            f"/api/notes/{note_id}/board/",
            {"version": preview.data["version"], "columns": edited},
        )
        self.assertEqual(accepted.status_code, 200, accepted.content)
        self.assertEqual(accepted.data["version"], 2)
        self.assertEqual(accepted.data["body"], "Buy oats; call Sam")
        self.assertEqual(accepted.data["columns"][0]["cards"][0]["text"], "Buy milk")
        self.assertEqual(Card.objects.filter(column__note_id=note_id).count(), 2)

        replay = self.alice.send(
            "put",
            f"/api/notes/{note_id}/board/",
            {"version": 1, "columns": edited},
        )
        self.assertEqual(replay.status_code, 409)
        self.assertEqual(Card.objects.filter(column__note_id=note_id).count(), 2)

        second = self.alice.send("post", f"/api/notes/{note_id}/organize/", {"version": 2})
        self.assertEqual(second.status_code, 200, second.content)
        self.assertEqual(second.data["columns"][0]["cards"][0]["id"], accepted.data["columns"][0]["cards"][0]["id"])
        self.assertEqual(Note.objects.get(pk=note_id).version, 2)

        other_tab = ApiClientHelper()
        other_tab.send("post", "/api/auth/login/", {"username": "alice", "password": PASSWORD})
        changed = other_tab.send(
            "patch",
            f"/api/notes/{note_id}/",
            {"version": 2, "body": "Buy oats; call Sam tomorrow"},
        )
        self.assertEqual(changed.status_code, 200, changed.content)
        rejected = self.alice.send(
            "put",
            f"/api/notes/{note_id}/board/",
            {"version": second.data["version"], "columns": second.data["columns"]},
        )
        self.assertEqual(rejected.status_code, 409)
        reloaded = self.alice.client.get(f"/api/notes/{note_id}/").data
        self.assertEqual(reloaded["version"], 3)
        self.assertEqual(reloaded["body"], "Buy oats; call Sam tomorrow")
        self.assertEqual(len(reloaded["columns"][0]["cards"]), 1)

    @override_settings(NOTE_ORGANIZER="notes.tests.providers.timeout_provider")
    def test_provider_timeout_leaves_manual_editing_available(self):
        self.sign_up(self.alice, "alice")
        note_id = self.alice.send("post", "/api/notes/", {"body": "Buy oats"}).data["id"]
        timed_out = self.alice.send("post", f"/api/notes/{note_id}/organize/", {"version": 1})
        self.assertEqual(timed_out.status_code, 504)
        self.assertEqual(Note.objects.get(pk=note_id).version, 1)
        manual = self.alice.send(
            "put",
            f"/api/notes/{note_id}/board/",
            {"version": 1, "columns": [{"name": "Shopping", "cards": [{"text": "Buy oats"}]}]},
        )
        self.assertEqual(manual.status_code, 200, manual.content)
        self.assertEqual(manual.data["columns"][0]["name"], "Shopping")

    @override_settings(NOTE_ORGANIZER="notes.tests.providers.invalid_provider")
    def test_invalid_provider_response_makes_no_write(self):
        self.sign_up(self.alice, "alice")
        note_id = self.alice.send("post", "/api/notes/", {"body": "Buy oats"}).data["id"]
        self.alice.send(
            "put",
            f"/api/notes/{note_id}/board/",
            {"version": 1, "columns": [{"name": "Shopping", "cards": [{"text": "Buy oats"}]}]},
        )
        rejected = self.alice.send("post", f"/api/notes/{note_id}/organize/", {"version": 2})
        self.assertEqual(rejected.status_code, 502)
        self.assertEqual(Note.objects.get(pk=note_id).version, 2)
        self.assertEqual(Card.objects.filter(column__note_id=note_id).count(), 1)

    @override_settings(NOTE_ORGANIZER="notes.tests.providers.exploding_provider", ORGANIZE_LIMIT_PER_HOUR=1)
    def test_blank_text_and_rate_limit(self):
        self.sign_up(self.alice, "alice")
        blank_id = self.alice.send("post", "/api/notes/", {"body": "   "}).data["id"]
        blank = self.alice.send("post", f"/api/notes/{blank_id}/organize/", {"version": 1})
        self.assertEqual(blank.status_code, 400)
        self.assertEqual(blank.data["detail"], "Add some text first")

        note_id = self.alice.send("post", "/api/notes/", {"body": "Buy oats"}).data["id"]
        first = self.alice.send("post", f"/api/notes/{note_id}/organize/", {"version": 1})
        second = self.alice.send("post", f"/api/notes/{note_id}/organize/", {"version": 1})
        self.assertEqual(first.status_code, 502)
        self.assertEqual(second.status_code, 429)
        self.assertEqual(Note.objects.get(pk=note_id).version, 1)

    def test_existing_cards_are_not_duplicated_by_a_preview(self):
        self.sign_up(self.alice, "alice")
        note_id = self.alice.send("post", "/api/notes/", {"body": "Buy oats"}).data["id"]
        saved = self.alice.send(
            "put",
            f"/api/notes/{note_id}/board/",
            {"version": 1, "columns": [{"name": "Shopping", "cards": [{"text": "Buy oats"}]}]},
        ).data
        preview = self.alice.send("post", f"/api/notes/{note_id}/organize/", {"version": 2})
        self.assertEqual(preview.status_code, 200, preview.content)
        self.assertEqual(len(preview.data["columns"][0]["cards"]), 1)
        self.assertEqual(preview.data["columns"][0]["cards"][0]["id"], saved["columns"][0]["cards"][0]["id"])
        self.assertEqual(Card.objects.filter(column__note_id=note_id).count(), 1)

    def test_note_list_is_paged(self):
        self.sign_up(self.alice, "alice")
        for index in range(21):
            self.alice.send("post", "/api/notes/", {"title": f"Note {index}", "body": ""})
        page = self.alice.client.get("/api/notes/")
        self.assertEqual(page.status_code, 200)
        self.assertEqual(page.data["count"], 21)
        self.assertEqual(len(page.data["results"]), 20)
        self.assertIsNotNone(page.data["next"])
        second = self.alice.client.get("/api/notes/?page=2")
        self.assertEqual(len(second.data["results"]), 1)
