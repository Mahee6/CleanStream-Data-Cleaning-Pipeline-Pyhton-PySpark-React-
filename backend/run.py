import sys
import asyncio

# Use SelectorEventLoop on Windows to avoid IOCP SSL errors with aiomysql
if sys.platform == "win32":
    asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())
    try:
        import uvicorn.loops.asyncio
        uvicorn.loops.asyncio.asyncio_loop_factory = lambda *args, **kwargs: asyncio.SelectorEventLoop
    except Exception:
        pass

import uvicorn

if __name__ == "__main__":
    uvicorn.run("app.main:app", host="0.0.0.0", port=8000, loop="asyncio")
