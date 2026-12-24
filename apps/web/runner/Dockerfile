# The machine a web check runs in: KiCad and the published BoardReadyOps, and nothing else.
# Built for Vercel Sandbox. See apps/web/runner/README.md.
# renovate: datasource=docker depName=node
FROM node:24-trixie-slim@sha256:fc3d17e5f2086c620cceb5410af6a7b1e44e6e3079865fbd991101784c896fe6 AS node

# renovate: datasource=docker depName=kicad/kicad
FROM kicad/kicad:10.0@sha256:a76312572fee46b01e877c387935de542c5715d5c538ae7a6b3557663e92cc10

ARG BOARDREADYOPS_VERSION

USER root
COPY --from=node /usr/local/bin/node /usr/local/bin/node
COPY --from=node /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/npm

RUN set -eux; \
    if ! printf '%s\n' "${BOARDREADYOPS_VERSION}" | grep -Eq '^[0-9]+\.[0-9]+\.[0-9]+$'; then \
      echo "BOARDREADYOPS_VERSION must be an exact semantic version." >&2; \
      exit 1; \
    fi; \
    NPM_CONFIG_UPDATE_NOTIFIER=false node /usr/local/lib/node_modules/npm/bin/npm-cli.js install \
      --global --ignore-scripts --no-audit --no-fund \
      "boardreadyops@${BOARDREADYOPS_VERSION}"; \
    rm -rf /usr/local/lib/node_modules/npm /root/.npm; \
    boardreadyops --version; \
    kicad-cli version

USER kicad
WORKDIR /home/kicad
