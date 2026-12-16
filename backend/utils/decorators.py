from functools import wraps

from flask import jsonify
from flask_jwt_extended import get_jwt, verify_jwt_in_request


def role_required(*roluri):
    """Allows the request only with a valid token whose `rol` claim is one of the given roles."""

    def decorator(view):
        @wraps(view)
        def wrapper(*args, **kwargs):
            verify_jwt_in_request()
            if get_jwt().get('rol') not in roluri:
                return jsonify(error='Acces interzis.'), 403
            return view(*args, **kwargs)

        return wrapper

    return decorator
