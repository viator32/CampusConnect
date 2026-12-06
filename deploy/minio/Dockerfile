FROM alpine:3.23

# Alpine community provides signed packages for amd64 and arm64. The
# upstream MinIO container registry no longer provides anonymous pulls.
RUN apk add --no-cache ca-certificates curl minio \
    && mkdir -p /data \
    && chown 10002:10002 /data

ENV HOME=/data
USER 10002:10002
EXPOSE 9000
ENTRYPOINT ["/usr/bin/minio"]
CMD ["server", "/data", "--console-address", ":9001"]
