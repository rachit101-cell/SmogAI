"""FastAPI application factory, lifespan, middleware, and router registration."""

from collections.abc import AsyncIterator, Awaitable, Callable
from contextlib import asynccontextmanager
from uuid import uuid4

import httpx
from fastapi import FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse

from app.api.assistant import router as assistant_router
from app.api.community import router as community_router
from app.api.environment import router as environment_router
from app.api.home import router as home_router
from app.api.plans import router as plans_router
from app.api.profile import router as profile_router
from app.api.session import router as session_router
from app.config import Settings, get_settings
from app.db import init_db_engine
from app.errors import ErrorDetail, ErrorResponse, register_exception_handlers


def create_app(settings: Settings | None = None) -> FastAPI:
    """Create and configure the FastAPI application."""
    cfg = settings or get_settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        """Manage shared DB engine and async HTTP client across application lifespan."""
        init_db_engine(cfg)
        app.state.http_client = httpx.AsyncClient(
            timeout=httpx.Timeout(cfg.provider_timeout_seconds),
            follow_redirects=False,
        )
        try:
            yield
        finally:
            await app.state.http_client.aclose()

    app = FastAPI(
        title=cfg.app_name,
        version=cfg.app_version,
        lifespan=lifespan,
        docs_url="/api/docs" if cfg.app_mode == "demo" else None,
        redoc_url=None,
    )

    app.add_middleware(GZipMiddleware, minimum_size=500)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[cfg.allowed_origin],
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
        allow_headers=["Content-Type", "X-CSRF-Token"],
    )

    @app.middleware("http")
    async def security_and_request_id_middleware(
        request: Request, call_next: Callable[[Request], Awaitable[Response]]
    ) -> Response:
        request_id = str(uuid4())
        request.state.request_id = request_id

        content_length = request.headers.get("content-length")
        if content_length is not None:
            try:
                if int(content_length) > cfg.max_body_bytes:
                    err = ErrorResponse(
                        error=ErrorDetail(
                            code="PAYLOAD_TOO_LARGE",
                            message="Request body exceeds maximum allowed size (64 KiB).",
                            request_id=request_id,
                        )
                    )
                    return JSONResponse(status_code=413, content=err.model_dump(exclude_none=True))
            except ValueError:
                pass

        body = await request.body()
        if len(body) > cfg.max_body_bytes:
            err = ErrorResponse(
                error=ErrorDetail(
                    code="PAYLOAD_TOO_LARGE",
                    message="Request body exceeds maximum allowed size (64 KiB).",
                    request_id=request_id,
                )
            )
            return JSONResponse(status_code=413, content=err.model_dump(exclude_none=True))

        response = await call_next(request)
        response.headers["X-Request-ID"] = request_id
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        if cfg.cookie_secure:
            response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
        return response

    register_exception_handlers(app)
    app.include_router(session_router, prefix="/api/v1")
    app.include_router(environment_router, prefix="/api/v1")
    app.include_router(profile_router, prefix="/api/v1")
    app.include_router(plans_router, prefix="/api/v1")
    app.include_router(home_router, prefix="/api/v1")
    app.include_router(assistant_router, prefix="/api/v1")
    app.include_router(community_router, prefix="/api/v1")
    return app


app = create_app()
