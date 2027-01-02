# What `bun run test:linux` runs, on the last commit. Each step that passed is skipped until a file changes.
FROM oven/bun:1.4.4 AS bun

FROM node:20.9.0 AS oldest-node

FROM node:24
# lsof finds the project a page comes from.
RUN apt-get update && apt-get install --yes lsof
COPY --from=bun /usr/local/bin/bun /usr/local/bin/bun
RUN ln -s bun /usr/local/bin/bunx
# Root can read and write everything, so a test of a file it may not open would fail.
USER node
ENV PATH="/home/node/.cargo/bin:$PATH"
RUN curl --proto '=https' --fail --silent --show-error https://sh.rustup.rs | sh -s -- -y --profile minimal
# The desktop app looks for projects in the folder of the person, and knows one by its `.git`.
RUN git init --quiet /home/node/retouche
WORKDIR /home/node/retouche
COPY --chown=node . .
RUN bun install --frozen-lockfile
RUN bun run test
RUN --mount=type=cache,target=/home/node/retouche/apps/desktop/target,uid=1000 \
  cd apps/desktop && cargo test --package retouche-core --locked
RUN bun run pack
# The oldest Node the package supports.
COPY --from=oldest-node /usr/local/bin/node /usr/local/bin/node
RUN bun run check:package
