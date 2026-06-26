"""In-memory per-IP rate limiting for abuse-prone API routes."""

from __future__ import annotations

import time
from collections import defaultdict
from typing import Annotated

from fastapi import Depends, HTTPException, Request, status

from config import Settings, get_settings

_WINDOW_SECONDS = 60


class InMemoryRateLimiter:
    """Sliding-window request counter keyed by client + route bucket."""

    def __init__(self) -> None:
        self._hits: dict[tuple[str, str], list[float]] = defaultdict(list)

    def check(self, bucket: str, client_key: str, limit: int) -> None:
        """Raise HTTP 429 when the client exceeds limit within the window."""
        now = time.monotonic()
        store_key = (bucket, client_key)
        recent = [ts for ts in self._hits[store_key] if ts > now - _WINDOW_SECONDS]
        if len(recent) >= limit:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Too many requests. Please try again later.",
            )
        recent.append(now)
        self._hits[store_key] = recent


_limiter = InMemoryRateLimiter()


def client_ip(request: Request) -> str:
    """Best-effort client IP, honoring reverse-proxy headers."""
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    if request.client:
        return request.client.host
    return "unknown"


def _enforce(request: Request, bucket: str, limit: int) -> None:
    _limiter.check(bucket, client_ip(request), limit)


def rate_limit_auth(
    request: Request,
    settings: Annotated[Settings, Depends(get_settings)],
) -> None:
    _enforce(request, "auth", settings.rate_limit_auth_per_minute)


def rate_limit_search(
    request: Request,
    settings: Annotated[Settings, Depends(get_settings)],
) -> None:
    _enforce(request, "search", settings.rate_limit_search_per_minute)


def rate_limit_refresh(
    request: Request,
    settings: Annotated[Settings, Depends(get_settings)],
) -> None:
    _enforce(request, "refresh", settings.rate_limit_refresh_per_minute)


def rate_limit_booking(
    request: Request,
    settings: Annotated[Settings, Depends(get_settings)],
) -> None:
    _enforce(request, "booking", settings.rate_limit_booking_per_minute)
