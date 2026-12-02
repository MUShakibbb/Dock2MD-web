FROM mambaorg/micromamba:2.0.5

USER root
RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates && rm -rf /var/lib/apt/lists/*
USER $MAMBA_USER

# Install exact Dock2MD scientific stack from conda-forge:
# - openbabel=3.1.1 (exact pin matching Dock2MD DD-280 / environment.yml)
# - plip=3.0.0 (exact pin required by plip_environment.py PLIP_PINNED_VERSION)
# - rdkit, numpy, pyyaml, lxml
# Plus lightweight web runtime (fastapi, uvicorn, python-multipart).
RUN micromamba install -y -n base -c conda-forge \
    python=3.12 \
    rdkit \
    numpy \
    pyyaml \
    lxml \
    openbabel=3.1.1 \
    plip=3.0.0 \
    fastapi \
    uvicorn \
    python-multipart \
    && micromamba clean --all --yes

ARG MAMBA_DOCKERFILE_ACTIVATE=1

# Install Dock2MD (main @ e808146: v0.5.1 + complexes interaction-only ranking) without overriding conda-forge scientific pins (--no-deps).
ARG DOCK2MD_REF=e8081467c95e512f8d3ca58874c11dfab00981e1
RUN pip install --no-cache-dir --no-deps "git+https://github.com/MUShakibbb/Dock2MD.git@${DOCK2MD_REF}"

WORKDIR /app
COPY --chown=$MAMBA_USER:$MAMBA_USER app/ /app/app/
COPY --chown=$MAMBA_USER:$MAMBA_USER sample_data/ /app/sample_data/

# Quick sanity check at image build time
RUN python -c "import importlib.metadata as m, dock2md, rdkit, plip, yaml, fastapi; print('Dock2MD:', dock2md.__version__, 'PLIP:', m.version('plip'))"

ENV PYTHONUNBUFFERED=1
ENV DOCK2MD_PYTHON=/opt/conda/bin/python
ENV MAX_UPLOAD_MB=4
ENV MAX_BATCH_UPLOAD_MB=25
ENV MAX_LIVE_POSES=150
ENV CMD_TIMEOUT_SEC=60
ENV JOB_TIMEOUT_SEC=900

EXPOSE 8000

# Single worker keeps idle RAM ~45 MB and peak RAM ~180-220 MB (well inside Render Free 512 MB).
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --workers 1 --timeout-keep-alive 30"]
