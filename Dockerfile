ARG FPP_VERSION=4.0.0a2

FROM sbtscala/scala-sbt:eclipse-temurin-25.0.5.1_2_1.x AS exporter
ARG FPP_VERSION
WORKDIR /src
COPY exporter exporter
COPY tools tools
RUN tools/build-exporter.sh --fpp "$FPP_VERSION"

FROM node:26-trixie-slim AS package
WORKDIR /src
COPY viewer/package.json viewer/package-lock.json viewer/
RUN cd viewer && npm ci --no-audit --no-fund
COPY . .
COPY --from=exporter /src/tools/bin/fpp.jar /src/tools/bin/fpp.version tools/bin/
COPY --from=exporter /src/exporter/target/fpp-to-model.jar exporter/target/
RUN tools/package.sh && mkdir /opt/fprime-viz && tar -xzf release/*.tar.gz -C /opt/fprime-viz --strip-components=1

FROM node:26-trixie-slim
COPY --from=eclipse-temurin:25-jre /opt/java/openjdk /opt/java/openjdk
COPY --from=package /opt/fprime-viz /opt/fprime-viz
ENV FPP_JAVA_HOME=/opt/java/openjdk \
    FPVIZ_DATA=/data \
    FPVIZ_LISTEN=0.0.0.0 \
    PORT=8080
RUN mkdir /data && chown node:node /data
USER node
VOLUME /data
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/healthz').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["/opt/fprime-viz/bin/fprime-viz", "host"]
