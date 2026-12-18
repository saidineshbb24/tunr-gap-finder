"""Errors the engine raises. The API maps them to the csp-be error shape (TRD 10): 404, 400 and 409. Nothing is swallowed."""


class TurnNotFound(KeyError):
    """An unknown turn id (404)."""


class StepNotFound(KeyError):
    """The turn has no such step in its plan (404)."""


class ResourceNotFound(KeyError):
    """An unknown resource id (404)."""


class InvalidOverride(ValueError):
    """A bad override: a date before the data date, or a missing reason (400)."""


class OverrideConflict(ValueError):
    """An override on a step that is already finished (409)."""


class OverrideStoreError(RuntimeError):
    """The overrides file could not be read or written. Surfaced to the caller, never reported as a success."""


class InvalidRent(ValueError):
    """A bad rent: not a positive amount up to the cap, or an unknown unit type (400)."""


class UnitNotFound(KeyError):
    """A unit code that is not in this property (404)."""


class RentStoreError(RuntimeError):
    """The rents file could not be read or written. Surfaced to the caller, never reported as a success."""
