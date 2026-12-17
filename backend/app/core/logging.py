import logging
import sys

_FORMAT = "%(asctime)s %(levelname)s [%(name)s] %(message)s"


def setup_logging() -> None:
    logging.basicConfig(level=logging.INFO, format=_FORMAT, stream=sys.stdout, force=True)


def get_logger(component: str) -> logging.Logger:
    return logging.getLogger(component)
