from uuid import UUID

from django.db import connection
from rest_framework.exceptions import ValidationError

from notes.models import Card, NoteColumn

COLUMN_POSITION = "note_column_position_unique"
CARD_POSITION = "card_position_unique"


def require_version(data):
    if "version" not in data:
        raise ValidationError({"version": ["This field is required."]})
    version = data["version"]
    if isinstance(version, bool) or not isinstance(version, int) or version < 1:
        raise ValidationError({"version": ["Enter a positive whole number."]})
    return version


def reject_unknown(data, allowed, label="request"):
    unknown = sorted(set(data) - set(allowed))
    if unknown:
        raise ValidationError({label: [f"Unknown field: {', '.join(unknown)}."]})


def _uuid(value, label):
    if isinstance(value, UUID):
        return value
    try:
        return UUID(str(value))
    except (TypeError, ValueError, AttributeError):
        raise ValidationError({label: ["Enter a valid id."]}) from None


def _text(value, *, blank_message, max_length=None):
    if not isinstance(value, str):
        raise ValidationError({"columns": ["Text must be a string."]})
    trimmed = value.strip()
    if not trimmed:
        raise ValidationError({"columns": [blank_message]})
    if max_length is not None and len(trimmed) > max_length:
        raise ValidationError({"columns": [f"Keep this to {max_length} characters."]})
    return trimmed


def replace_board(note, columns):
    """Replace the note's columns and cards. The caller updates the note version."""
    if not isinstance(columns, list):
        raise ValidationError({"columns": ["Expected a list of columns."]})

    old_columns = {column.id: column for column in note.columns.all()}
    old_cards = {card.id: card for card in Card.objects.filter(column__note=note)}
    seen_columns = set()
    seen_cards = set()
    plan = []

    for column_data in columns:
        if not isinstance(column_data, dict):
            raise ValidationError({"columns": ["Each column must be an object."]})
        reject_unknown(column_data, {"id", "name", "cards"}, "columns")
        if "name" not in column_data or "cards" not in column_data:
            raise ValidationError({"columns": ["Each column needs a name and cards."]})
        name = _text(
            column_data["name"],
            blank_message="Column name cannot be blank.",
            max_length=100,
        )
        cards = column_data["cards"]
        if not isinstance(cards, list):
            raise ValidationError({"columns": ["Cards must be a list."]})

        column_id = column_data.get("id")
        if column_id is not None:
            column_id = _uuid(column_id, "columns")
            if column_id in seen_columns or column_id not in old_columns:
                raise ValidationError({"columns": ["Column id is not on this note."]})
            seen_columns.add(column_id)

        card_plan = []
        for card_data in cards:
            if not isinstance(card_data, dict):
                raise ValidationError({"columns": ["Each card must be an object."]})
            reject_unknown(card_data, {"id", "text"}, "columns")
            if "text" not in card_data:
                raise ValidationError({"columns": ["Each card needs text."]})
            text = _text(card_data["text"], blank_message="Card text cannot be blank.")
            card_id = card_data.get("id")
            if card_id is not None:
                card_id = _uuid(card_id, "columns")
                if card_id in seen_cards or card_id not in old_cards:
                    raise ValidationError({"columns": ["Card id is not on this note."]})
                seen_cards.add(card_id)
            card_plan.append((card_id, text))
        plan.append((column_id, name, card_plan))

    kept_column_ids = []
    kept_card_ids = []
    for position, (column_id, name, card_plan) in enumerate(plan):
        if column_id is None:
            column = NoteColumn.objects.create(note=note, name=name, position=position)
        else:
            column = old_columns[column_id]
            column.name = name
            column.position = position
            column.save(update_fields=["name", "position"])
        kept_column_ids.append(column.id)
        for index, (card_id, text) in enumerate(card_plan):
            if card_id is None:
                card = Card.objects.create(column=column, text=text, position=index)
            else:
                card = old_cards[card_id]
                card.column = column
                card.text = text
                card.position = index
                card.save(update_fields=["column", "text", "position"])
            kept_card_ids.append(card.id)

    removed_cards = Card.objects.filter(column__note=note)
    removed_columns = NoteColumn.objects.filter(note=note)
    if kept_card_ids:
        removed_cards = removed_cards.exclude(id__in=kept_card_ids)
    if kept_column_ids:
        removed_columns = removed_columns.exclude(id__in=kept_column_ids)
    removed_cards.delete()
    removed_columns.delete()


def check_deferred_constraints():
    if connection.vendor != "postgresql":
        return
    names = ", ".join(connection.ops.quote_name(name) for name in (COLUMN_POSITION, CARD_POSITION))
    with connection.cursor() as cursor:
        cursor.execute(f"SET CONSTRAINTS {names} IMMEDIATE")
        cursor.execute(f"SET CONSTRAINTS {names} DEFERRED")
