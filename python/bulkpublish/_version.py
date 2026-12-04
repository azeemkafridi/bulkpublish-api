"""The SDK's version, in one place.

Read by ``bulkpublish.__version__`` and by the User-Agent the client sends.
Keep it equal to ``version`` in ``pyproject.toml``; ``tests/test_version.py``
fails when the two differ.
"""

__version__ = "0.52.2"
