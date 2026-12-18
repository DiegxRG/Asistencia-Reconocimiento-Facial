import logging
import time

from .db import SessionLocal
from .services import process_next

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")


def main():
    logging.info("Worker de laboratorio iniciado. Solo procesa datos simulados.")
    try:
        while True:
            try:
                with SessionLocal() as db:
                    worked = process_next(db)
                if not worked:
                    time.sleep(0.5)
            except Exception:
                logging.error("Base o procesamiento no disponible; se reintentará sin descartar el trabajo.")
                time.sleep(2)
    except KeyboardInterrupt:
        logging.info("Worker detenido.")


if __name__ == "__main__":
    main()

