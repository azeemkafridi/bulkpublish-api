from bulkpublish.exceptions import BulkPublishError, ConflictError


def test_code_nested():
    err = BulkPublishError("x", 403, {"error": {"message": "x", "code": "QUOTA_EXCEEDED"}})
    assert err.code == "QUOTA_EXCEEDED"


def test_code_beside_message():
    err = ConflictError("x", 409, {"error": "x", "code": "CHANNEL_NEEDS_RECONNECT"})
    assert err.code == "CHANNEL_NEEDS_RECONNECT"


def test_code_missing():
    assert BulkPublishError("x", 500, {"error": "x"}).code is None
    assert BulkPublishError("x").code is None
