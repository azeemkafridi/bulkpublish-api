"""The version the package reports must be the version it is published as."""

import re
from pathlib import Path

import bulkpublish
from bulkpublish.client import _user_agent


def _pyproject_version() -> str:
    text = (Path(__file__).resolve().parents[1] / "pyproject.toml").read_text()
    match = re.search(r'^version\s*=\s*"([^"]+)"', text, re.MULTILINE)
    assert match, "no version in pyproject.toml"
    return match.group(1)


def test_version_matches_pyproject() -> None:
    assert bulkpublish.__version__ == _pyproject_version()


def test_user_agent_carries_package_version() -> None:
    assert _user_agent() == f"bulkpublish-python/{bulkpublish.__version__}"
