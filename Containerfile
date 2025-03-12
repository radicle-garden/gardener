ARG RADICLE_VERSION
FROM quay.io/radicle_in_containers/heartwood:$RADICLE_VERSION as heartwood

FROM alpine:3.20
RUN apk add git

ARG RADICLE_VERSION
ARG PLATFORM
ENV RADICLE_USER_ID=11011 RADICLE_GROUP_ID=11011

COPY --from=heartwood /builds/radicle-$RADICLE_VERSION-$PLATFORM.tar.xz .

RUN tar xf radicle-$RADICLE_VERSION-$PLATFORM.tar.xz

RUN mv radicle-$RADICLE_VERSION-$PLATFORM/bin/rad /usr/local/bin/ && \
    mv radicle-$RADICLE_VERSION-$PLATFORM/bin/git-remote-rad /usr/local/bin/ && \
    mv radicle-$RADICLE_VERSION-$PLATFORM/bin/radicle-node /usr/local/bin/

RUN rm -rf radicle-$RADICLE_VERSION-$PLATFORM/

# Create a non-root user
RUN addgroup -S radicle -g $RADICLE_GROUP_ID  && adduser -S radicle -G radicle -u $RADICLE_USER_ID

# Change ownership of necessary directories/files
RUN chown -R radicle:radicle /home/radicle /usr/local/bin/radicle-node /usr/local/bin/rad  /usr/local/bin/git-remote-rad

USER radicle

WORKDIR /home/radicle

EXPOSE 8776

ENTRYPOINT ["/usr/local/bin/radicle-node"]
