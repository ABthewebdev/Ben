from django.urls import path

from notes import views

urlpatterns = [
    path("auth/session/", views.session_view, name="session"),
    path("auth/signup/", views.signup_view, name="signup"),
    path("auth/login/", views.login_view, name="login"),
    path("auth/logout/", views.logout_view, name="logout"),
    path("notes/", views.notes_view, name="notes"),
    path("notes/<uuid:note_id>/", views.note_detail_view, name="note-detail"),
    path("notes/<uuid:note_id>/board/", views.board_view, name="note-board"),
    path("notes/<uuid:note_id>/organize/", views.organize_view, name="note-organize"),
]
