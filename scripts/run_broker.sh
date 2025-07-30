#!/usr/bin/env bash

# Get command-line arguments
RAD_USER="$1"
RAD_HOME="$2"

# Check if required arguments are provided
if [ -z "$RAD_HOME" ] || [ -z "$RAD_USER" ]; then
    echo "Error: Missing required arguments"
    echo "Usage: $0 <radicle_username> <radicle_home_directory>"
    exit 1
fi

LOG_FILE="${RAD_HOME}/broker/broker.log"
#touch $LOG_FILE

echo "Starting container..." >> "$LOG_FILE"
/opt/podman/bin/podman run \
    --platform linux/amd64 \
    --name ${RAD_USER}-broker \
    --volume ${RAD_HOME}:/radicle \
    --volume ${RAD_HOME}/broker/data:/data \
    --volume ${RAD_HOME}/broker/broker-config.yaml:/home/radicle/broker-config.yaml \
    --volume ${db_path}:/data/webhooks.sqlite \
    --env RUST_LOG=debug \
    --env RUST_BACKTRACE=1 \
    --env GIT_TRACE=1 \
    --env GIT_TRACE_PACKET=1 \
    --env RAD_HOME=/radicle \
    --restart on-failure \
    quay.io/radicle_in_containers/radicle-broker:0.14.0 \
    --log-level debug \
    --config /home/radicle/broker-config.yaml \
    process-events >> "$LOG_FILE" 2>&1

echo "Container start result: $?" >> "$LOG_FILE"