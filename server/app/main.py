from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .routers import auth, health, ingots, leaderboard, manifest, notice, save

app = FastAPI(
    title="Xiyou API",
    version="1.0.0",
    docs_url=None,
    redoc_url=None,
    openapi_url=None,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "https://makefuturable.xyz",
        "https://www.makefuturable.xyz",
        "https://localhost",
        "capacitor://localhost",
        "http://localhost",
    ],
    allow_methods=["GET", "POST", "PUT", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)

for module in (health, auth, save, ingots, manifest, notice, leaderboard):
    app.include_router(module.router, prefix="/api/v1")
