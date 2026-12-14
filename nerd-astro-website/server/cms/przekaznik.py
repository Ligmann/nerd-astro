"""
Relay of the CMS mail: passes TCP from the CMS, which has no internet, to one address and nowhere else.
It sees only encrypted data: the CMS checks the certificate of the mail server by itself. No secrets here.
  python przekaznik.py ssl0.ovh.net:465
"""
import asyncio
import contextlib
import sys

HOST, PORT = sys.argv[1].rsplit(':', 1)
LIFE, AT_ONCE = 90, 8
open_now = 0


async def copy(reader, writer):
    with contextlib.suppress(OSError):
        while chunk := await reader.read(16384):
            writer.write(chunk)
            await writer.drain()


async def passing(reader, writer):
    global open_now
    if open_now >= AT_ONCE:
        writer.close()
        return
    open_now += 1
    out = None
    try:
        async with asyncio.timeout(LIFE):
            there, out = await asyncio.wait_for(asyncio.open_connection(HOST, int(PORT)), 8)
            # the first side that ends closes both
            await asyncio.wait([asyncio.create_task(copy(reader, out)), asyncio.create_task(copy(there, writer))],
                               return_when=asyncio.FIRST_COMPLETED)
    except (OSError, TimeoutError) as e:
        print(f'no connection to the mail server: {type(e).__name__}', flush=True)
    finally:
        open_now -= 1
        for w in (writer, out):
            if w:
                w.close()


async def main():
    server = await asyncio.start_server(passing, '0.0.0.0', 4465)
    print(f'passing to {HOST}:{PORT}', flush=True)
    async with server:
        await server.serve_forever()


asyncio.run(main())
