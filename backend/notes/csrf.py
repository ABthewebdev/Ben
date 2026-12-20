from django.http import JsonResponse


def failure(request, reason=""):
    return JsonResponse({"code": 403, "detail": "CSRF verification failed."}, status=403)
