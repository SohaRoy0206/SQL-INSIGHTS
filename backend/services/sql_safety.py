import sqlparse
from sqlparse import tokens

from services.errors import APIError


_DISALLOWED_KEYWORDS = {
    "ALTER",
    "CALL",
    "COMMIT",
    "CREATE",
    "DELETE",
    "DECLARE",
    "DROP",
    "EXEC",
    "EXECUTE",
    "GRANT",
    "INTO",
    "INSERT",
    "LOCK",
    "MERGE",
    "NEXTVAL",
    "REVOKE",
    "ROLLBACK",
    "SAVEPOINT",
    "TRUNCATE",
    "UPDATE",
}
_DISALLOWED_ORACLE_PACKAGES = ("DBMS_", "UTL_", "JAVA_")


def validate_read_only_select(sql):
    if not isinstance(sql, str) or not sql.strip():
        raise APIError(400, "invalid_query", "Provide a non-empty SQL query.")

    statements = [statement for statement in sqlparse.parse(sql) if str(statement).strip()]
    if len(statements) != 1:
        raise APIError(
            400,
            "multiple_statements_not_allowed",
            "Submit exactly one SQL statement per request.",
        )

    statement = statements[0]
    if statement.get_type() != "SELECT":
        raise APIError(
            400,
            "read_only_select_required",
            "Only read-only SELECT statements are allowed.",
        )

    for token in statement.flatten():
        if token.ttype in tokens.Comment:
            continue
        normalized = token.normalized.upper()
        if (
            token.ttype in tokens.Keyword
            and normalized in _DISALLOWED_KEYWORDS
        ) or (
            normalized in {"NEXTVAL", "CURRVAL"}
            and token.ttype not in tokens.Literal.String
        ) or (
            token.ttype not in tokens.Literal.String
            and normalized.startswith(_DISALLOWED_ORACLE_PACKAGES)
        ):
            raise APIError(
                400,
                "read_only_select_required",
                "The query contains a keyword that is not allowed in read-only mode.",
            )

    return sql.strip()
