"""Validation of the local data sent by owners (proposals and edits)."""
from models.constants import (
    LAT_RANGE, LNG_RANGE, MASIVE, MAX_ALTITUDINE, MAX_NUME_LOCAL, MAX_PRET_MEDIU, MAX_PROGRAM,
    SPECIFICURI_CULINARE, TIPURI_LOCAL,
)
from utils.helpers import is_int, is_number

# fields an owner may change on an approved local; name, massif and position are changed only by a new proposal
EDITABLE_FIELDS = ('tip_local', 'specific_culinar', 'program', 'pret_mediu')
PROPOSAL_FIELDS = ('nume', 'tip_local', 'specific_culinar', 'masiv', 'altitudine', 'lat', 'lng', 'program', 'pret_mediu')
REQUIRED_PROPOSAL_FIELDS = ('nume', 'tip_local', 'specific_culinar', 'masiv', 'altitudine', 'lat', 'lng')


def _text(value, max_length):
    return isinstance(value, str) and 0 < len(value.strip()) <= max_length


CHECKS = {
    'nume': lambda v: _text(v, MAX_NUME_LOCAL),
    'tip_local': lambda v: v in TIPURI_LOCAL,
    'specific_culinar': lambda v: v in SPECIFICURI_CULINARE,
    'masiv': lambda v: v in MASIVE,
    'altitudine': lambda v: is_int(v) and 0 < v <= MAX_ALTITUDINE,
    'lat': lambda v: is_number(v) and LAT_RANGE[0] <= v <= LAT_RANGE[1],
    'lng': lambda v: is_number(v) and LNG_RANGE[0] <= v <= LNG_RANGE[1],
    'program': lambda v: _text(v, MAX_PROGRAM),
    'pret_mediu': lambda v: is_number(v) and 0 <= v <= MAX_PRET_MEDIU,
}


def _validate(data, allowed, required):
    """Returns (clean data, None) or (None, list of invalid fields)."""
    if not isinstance(data, dict):
        return None, list(required)
    clean, invalid = {}, []
    for field in allowed:
        if field not in data or data[field] is None:
            if field in required:
                invalid.append(field)
            continue
        value = data[field]
        if not CHECKS[field](value):
            invalid.append(field)
        else:
            clean[field] = value.strip() if isinstance(value, str) else value
    return (None, invalid) if invalid else (clean, None)


def validate_proposal(data):
    return _validate(data, PROPOSAL_FIELDS, REQUIRED_PROPOSAL_FIELDS)


def validate_edit(data):
    clean, invalid = _validate(data, EDITABLE_FIELDS, ())
    if clean is not None and not clean:
        return None, list(EDITABLE_FIELDS)  # nothing to change
    return clean, invalid


def invalid_message(fields):
    return f"Date invalide pentru local: {', '.join(fields)}."
