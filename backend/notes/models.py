import uuid

from django.conf import settings
from django.db import models


class Note(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="notes",
    )
    title = models.CharField(max_length=255, blank=True, default="")
    body = models.TextField(blank=True, default="")
    version = models.PositiveBigIntegerField(default=1)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "note"
        indexes = [
            models.Index(
                fields=["owner", "-updated_at", "id"],
                name="note_owner_updated_id",
            )
        ]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(version__gte=1),
                name="note_version_positive",
            )
        ]

    def __str__(self):
        return self.title or "Untitled"


class NoteColumn(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    note = models.ForeignKey(Note, on_delete=models.CASCADE, related_name="columns")
    name = models.CharField(max_length=100)
    position = models.PositiveIntegerField()

    class Meta:
        db_table = "note_column"
        ordering = ["position", "id"]
        constraints = [
            models.UniqueConstraint(
                fields=["note", "position"],
                name="note_column_position_unique",
                deferrable=models.Deferrable.DEFERRED,
            ),
            models.CheckConstraint(
                condition=models.Q(position__gte=0),
                name="note_column_position_nonnegative",
            ),
        ]

    def __str__(self):
        return self.name


class Card(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    column = models.ForeignKey(
        NoteColumn,
        on_delete=models.CASCADE,
        related_name="cards",
    )
    text = models.TextField()
    position = models.PositiveIntegerField()

    class Meta:
        db_table = "card"
        ordering = ["position", "id"]
        constraints = [
            models.UniqueConstraint(
                fields=["column", "position"],
                name="card_position_unique",
                deferrable=models.Deferrable.DEFERRED,
            ),
            models.CheckConstraint(
                condition=models.Q(position__gte=0),
                name="card_position_nonnegative",
            ),
        ]

    def __str__(self):
        return self.text
