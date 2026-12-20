import re
from importlib import import_module

from django.conf import settings
from django.core.cache import cache

from notes.board import _text


class ProviderTimeout(Exception):
    pass


class ProviderError(Exception):
    pass


def fake_provider(body, columns):
    """Deterministic stand-in until the real provider contract is confirmed."""
    if body.strip() == "Buy oats; call Sam" and not columns:
        return [
            {"name": "Shopping", "cardTexts": ["Buy oats"]},
            {"name": "Calls", "cardTexts": ["Call Sam"]},
        ]
    parts = [part.strip() for part in re.split(r"[;\n]+", body) if part.strip()]
    if columns:
        return [{"columnIndex": 0, "cardTexts": parts}]
    if not parts:
        return []
    return [{"name": "Notes", "cardTexts": parts}]


def current_provider():
    module_name, function_name = settings.NOTE_ORGANIZER.rsplit(".", 1)
    module = import_module(module_name)
    return getattr(module, function_name)


def allow_request(user_id):
    limit = settings.ORGANIZE_LIMIT_PER_HOUR
    if limit is None:
        return True
    if limit <= 0:
        return False
    key = f"organize-limit:{user_id}"
    added = cache.add(key, 1, timeout=3600)
    if added:
        return True
    try:
        current = cache.incr(key)
    except ValueError:
        cache.set(key, 1, timeout=3600)
        return True
    if current > limit:
        return False
    return True


def _copy_board(columns):
    copied = []
    seen = set()
    for column in columns:
        cards = []
        for card in column["cards"]:
            text = card["text"].strip()
            cards.append({"id": card["id"], "text": card["text"]})
            seen.add(text)
        copied.append({"id": column["id"], "name": column["name"], "cards": cards})
    return copied, seen


def _card_texts(group):
    texts = group.get("cardTexts")
    if not isinstance(texts, list) or any(not isinstance(text, str) for text in texts):
        raise ProviderError("Card suggestions must be strings.")
    cleaned = []
    for text in texts:
        try:
            cleaned.append(_text(text, blank_message="blank"))
        except Exception as exc:
            raise ProviderError("Card suggestion is blank.") from exc
    return cleaned


def suggest_board(body, columns, provider):
    try:
        groups = provider(body, columns)
    except ProviderTimeout:
        raise
    except ProviderError:
        raise
    except Exception as exc:
        raise ProviderError("The organizer failed.") from exc

    if not isinstance(groups, list):
        raise ProviderError("The organizer response must be a list.")

    proposed, seen = _copy_board(columns)
    for group in groups:
        if not isinstance(group, dict):
            raise ProviderError("Each suggestion group must be an object.")
        texts = _card_texts(group)
        if columns:
            if set(group) - {"columnIndex", "cardTexts"}:
                raise ProviderError("Existing boards only accept column indexes.")
            index = group.get("columnIndex")
            if isinstance(index, bool) or not isinstance(index, int):
                raise ProviderError("Column index is invalid.")
            if index < 0 or index >= len(proposed):
                raise ProviderError("Column index is unknown.")
            target = proposed[index]
        else:
            if set(group) - {"name", "cardTexts"}:
                raise ProviderError("A new board only accepts column names.")
            try:
                name = _text(group.get("name", ""), blank_message="blank", max_length=100)
            except Exception as exc:
                raise ProviderError("Suggested column name is invalid.") from exc
            target = next((column for column in proposed if column["name"] == name), None)
            if target is None:
                target = {"name": name, "cards": []}
                proposed.append(target)
        for text in texts:
            if text in seen:
                continue
            target["cards"].append({"text": text})
            seen.add(text)
    return proposed
