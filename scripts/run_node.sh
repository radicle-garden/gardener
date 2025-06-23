#!/usr/bin/env bash

# Get command-line arguments
RAD_USER="$1"
RAD_HOME="$2"
PORT="$3"

# Check if required arguments are provided
if [ -z "$RAD_HOME" ] || [ -z "$PORT" ] || [ -z "$RAD_USER" ]; then
    echo "Error: Missing required arguments"
    echo "Usage: $0 <radicle_username> <radicle_home_directory> <port>"
    exit 1
fi

LOG_FILE="${RAD_HOME}/node.log"

echo "Starting container..." >> "$LOG_FILE"
/opt/podman/bin/podman run \
    --platform linux/amd64 \
    --name ${RAD_USER}-node \
    --publish ${PORT}:8776 \
    --volume ${RAD_HOME}:/radicle \
    --env RUST_LOG=debug \
    --env RUST_BACKTRACE=1 \
    --env GIT_TRACE=1 \
    --env GIT_TRACE_PACKET=1 \
    --env RAD_HOME=/radicle \
    --restart on-failure \
    quay.io/radicle_garden/radicle-node:1.2.0 \
    --log debug \
    --listen 0.0.0.0:8776 >> "$LOG_FILE" 2>&1

echo "Container start result: $?" >> "$LOG_FILE"