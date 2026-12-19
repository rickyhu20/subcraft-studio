from contextlib import asynccontextmanager
from pathlib import Path
from typing import AsyncGenerator
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from api.presets import router as presets_router
from api.system import router as system_router
from api.tasks import router as tasks_router
from db.database import BASE_DIR, WORKSPACE_DIR, init_db
from services.queue_worker import queue_worker

FRONTEND_DIST_DIR = BASE_DIR.parent / "frontend" / "dist"


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:
    await init_db()
    queue_worker.start()
    yield
    queue_worker.stop()


app = FastAPI(
    title="SubCraft Studio Local Engine",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(system_router)
app.include_router(presets_router)
app.include_router(tasks_router)

# Mount workspace directory for streaming local video previews & downloading exported MP4/SRT/ASS
app.mount("/media", StaticFiles(directory=str(WORKSPACE_DIR)), name="media")

# Mount compiled frontend production assets for standalone Desktop App mode
if (FRONTEND_DIST_DIR / "assets").exists():
    app.mount(
        "/assets",
        StaticFiles(directory=str(FRONTEND_DIST_DIR / "assets")),
        name="frontend_assets",
    )


@app.get("/{full_path:path}")
async def serve_spa_frontend(full_path: str):
    index_file = FRONTEND_DIST_DIR / "index.html"
    if full_path:
        candidate = (FRONTEND_DIST_DIR / full_path).resolve()
        if str(candidate).startswith(str(FRONTEND_DIST_DIR.resolve())) and candidate.is_file():
            return FileResponse(str(candidate))
    if index_file.exists():
        return FileResponse(str(index_file))
    return {"service": "SubCraft Studio Backend", "status": "running"}
