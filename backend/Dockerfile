# backend/Dockerfile
FROM python:3.11-slim

# Prevent Python from writing .pyc files and enable unbuffered output
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PYTHONPATH=/app

WORKDIR /app

# Install Python dependencies (cached via BuildKit mount for fast rebuilds; all deps ship manylinux wheels)
COPY requirements.txt .
RUN --mount=type=cache,target=/root/.cache/pip \
    pip install -r requirements.txt

# Create persistence directories for locally uploaded media
RUN mkdir -p /app/public/images/products /app/public/images/lookbooks

# Copy backend application source code
COPY . .

# Set execution permissions on entrypoint script
RUN chmod +x /app/entrypoint.sh

EXPOSE 8000

# Container healthcheck using Python stdlib (avoids apt-get/curl dependency)
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
    CMD python -c "import urllib.request, sys; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:8000/api/health').status == 200 else 1)"

ENTRYPOINT ["/app/entrypoint.sh"]

