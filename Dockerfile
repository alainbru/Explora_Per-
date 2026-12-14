FROM gcc:13-bookworm AS build
WORKDIR /app

COPY src/ ./src/
COPY tests/ ./tests/

RUN g++ -std=c++17 -O2 tests/test_all.cpp -o /tmp/test_all \
    && /tmp/test_all

RUN g++ -std=c++17 -O2 -pthread -static-libstdc++ -static-libgcc \
    src/main.cpp -o /app/servidor

FROM debian:bookworm-slim AS runtime
WORKDIR /app

RUN useradd --uid 10001 --user-group --no-create-home --home-dir /nonexistent --shell /usr/sbin/nologin appuser \
    && mkdir -p /app/data

COPY --from=build /app/servidor ./servidor
COPY --chown=appuser:appuser web/ ./web/
COPY --chown=appuser:appuser data/atractivos.json data/alojamientos.csv ./data/

USER appuser
EXPOSE 10000

CMD ["./servidor", "."]
