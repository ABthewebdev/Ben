from django.contrib import admin

from notes.models import Card, Note, NoteColumn


class NoteColumnInline(admin.TabularInline):
    model = NoteColumn
    extra = 0


@admin.register(Note)
class NoteAdmin(admin.ModelAdmin):
    list_display = ("title", "owner", "version", "updated_at")
    inlines = [NoteColumnInline]


@admin.register(Card)
class CardAdmin(admin.ModelAdmin):
    list_display = ("text", "column", "position")
