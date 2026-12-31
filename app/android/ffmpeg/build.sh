#!/usr/bin/env bash
# Builds the ffmpeg the Android app ships. Runs on Linux or in WSL with NDK 27.1, make, cmake, ninja,
# pkg-config and autotools-dev (for config.sub).
# Usage: ANDROID_NDK=/path/to/ndk build.sh <arm64-v8a|x86_64> <output directory>
#
# The result is committed: the programs under app/src/main/jniLibs, their libraries next to this script, from
# where app/tools.gradle packs them. An app build therefore never depends on the upstream download servers.
#
# The app only accepts links of the platforms in PlatformRegistry.kt. They deliver MP4, WebM, MPEG-TS, FLV
# and the usual audio files, live streams come as HLS or DASH. yt-dlp merges, repairs and extracts them
# without ever encoding a video. All parsers and bitstream filters stay in, they are small.
set -euo pipefail

ABI=$1
OUT=$(realpath -m "$2")
API=24
WORK=$(mktemp -d)
PREFIX="$WORK/prefix"
JOBS=${JOBS:-$(nproc)}
trap 'rm -rf "$WORK"' EXIT
TOOLCHAIN="$ANDROID_NDK/toolchains/llvm/prebuilt/linux-x86_64"

case "$ABI" in
  arm64-v8a) TRIPLE=aarch64-linux-android; FFMPEG_ARCH=(--arch=aarch64 --cpu=armv8-a) ;;
  x86_64) TRIPLE=x86_64-linux-android; FFMPEG_ARCH=(--arch=x86_64 --disable-x86asm) ;;
  *) echo "Unknown ABI: $ABI" >&2; exit 1 ;;
esac

export CC="$TOOLCHAIN/bin/$TRIPLE$API-clang" CXX="$TOOLCHAIN/bin/$TRIPLE$API-clang++"
export AR="$TOOLCHAIN/bin/llvm-ar" RANLIB="$TOOLCHAIN/bin/llvm-ranlib" STRIP="$TOOLCHAIN/bin/llvm-strip"
export CFLAGS="-O2 -fPIC -ffunction-sections -fdata-sections"

fetch() {
  local url=$1 sha256=$2 dir=$3
  curl -sSfL --retry 3 -o "$WORK/archive" "$url"
  echo "$sha256  $WORK/archive" | sha256sum --check --quiet
  mkdir "$WORK/$dir"
  tar xf "$WORK/archive" -C "$WORK/$dir" --strip-components=1
}

cmake_install() {
  local dir=$1
  shift
  cmake -S "$WORK/$dir" -B "$WORK/$dir/out" -G Ninja \
    -DCMAKE_TOOLCHAIN_FILE="$ANDROID_NDK/build/cmake/android.toolchain.cmake" \
    -DANDROID_ABI="$ABI" -DANDROID_PLATFORM="android-$API" \
    -DCMAKE_BUILD_TYPE=Release -DCMAKE_INSTALL_PREFIX="$PREFIX" -DBUILD_SHARED_LIBS=OFF "$@"
  cmake --build "$WORK/$dir/out" --target install -j "$JOBS"
}

fetch https://ffmpeg.org/releases/ffmpeg-7.1.6.tar.xz \
  d1406dea139dba8b99409d78222272fe25fe30cc5dad7e11c70874f45e4ed17f ffmpeg
fetch https://downloads.sourceforge.net/project/lame/lame/3.100/lame-3.100.tar.gz \
  ddfe36cab873794038ae2c1210557ad34857a4b6bdc515785d1da9e175b1da1e lame
fetch https://downloads.xiph.org/releases/opus/opus-1.5.2.tar.gz \
  65c1d2f78b9f2fb20082c38cbe47c951ad5839345876e46941612ee87f9a7ce1 opus
fetch https://github.com/Mbed-TLS/mbedtls/releases/download/mbedtls-3.6.8/mbedtls-3.6.8.tar.bz2 \
  bc54b818e87f49c0b3281dd85d24adaede0e63b4e822e3fbd49c005a38b9595b mbedtls
fetch https://download.gnome.org/sources/libxml2/2.14/libxml2-2.14.6.tar.xz \
  7ce458a0affeb83f0b55f1f4f9e0e55735dbfc1a9de124ee86fb4a66b597203a libxml2

# lame's own config.sub predates Android on arm64.
cp "${CONFIG_SUB_DIR:-/usr/share/misc}"/config.{sub,guess} "$WORK/lame/"
(
  cd "$WORK/lame"
  ./configure --host="$TRIPLE" --prefix="$PREFIX" --disable-shared --enable-static --disable-frontend --disable-decoder
  make -j "$JOBS" install
)
cmake_install opus -DOPUS_BUILD_PROGRAMS=OFF -DOPUS_BUILD_TESTING=OFF
cmake_install mbedtls -DENABLE_PROGRAMS=OFF -DENABLE_TESTING=OFF
# Only the DASH demuxer reads XML, and it needs nothing beyond the plain parser and tree.
cmake_install libxml2 -DLIBXML2_WITH_ICONV=OFF -DLIBXML2_WITH_ZLIB=OFF -DLIBXML2_WITH_LZMA=OFF \
  -DLIBXML2_WITH_PYTHON=OFF -DLIBXML2_WITH_PROGRAMS=OFF -DLIBXML2_WITH_TESTS=OFF -DLIBXML2_WITH_THREADS=OFF \
  -DLIBXML2_WITH_HTML=OFF -DLIBXML2_WITH_CATALOG=OFF -DLIBXML2_WITH_DEBUG=OFF -DLIBXML2_WITH_SCHEMAS=OFF \
  -DLIBXML2_WITH_SCHEMATRON=OFF -DLIBXML2_WITH_RELAXNG=OFF -DLIBXML2_WITH_XINCLUDE=OFF -DLIBXML2_WITH_XPTR=OFF \
  -DLIBXML2_WITH_C14N=OFF -DLIBXML2_WITH_MODULES=OFF

DECODERS=aac,aac_latm,ac3,alac,amrnb,amrwb,eac3,flac,mp1float,mp2float,mp3,mp3float,opus,pcm_alaw,pcm_f32le,pcm_f64le,pcm_mulaw,pcm_s16be,pcm_s16le,pcm_s24be,pcm_s24le,pcm_s32be,pcm_s32le,pcm_u8,vorbis,av1,bmp,flv,gif,h263,h264,hevc,mjpeg,mpeg1video,mpeg2video,mpeg4,png,rawvideo,vp8,vp9,webp,ass,ccaption,movtext,srt,ssa,subrip,text,webvtt
DEMUXERS=aac,ac3,aiff,amr,ass,av1,avi,caf,concat,dash,data,eac3,ffmetadata,flac,flv,gif,h264,hevc,hls,image2,image2pipe,image_jpeg_pipe,image_png_pipe,image_webp_pipe,ivf,live_flv,matroska,mjpeg,mov,mp3,mpegps,mpegts,ogg,rawvideo,srt,wav,webm_dash_manifest,webvtt
MUXERS=ac3,adts,aiff,ass,caf,data,eac3,ffmetadata,flac,flv,gif,h264,hevc,image2,image2pipe,ipod,matroska,matroska_audio,mjpeg,mov,mp3,mp4,mpegts,null,ogg,opus,pcm_s16le,rawvideo,srt,wav,webm,webp,webvtt
PROTOCOLS=concat,concatf,crypto,data,fd,file,hls,http,httpproxy,https,pipe,subfile,tcp,tls
ENCODERS=aac,ac3,alac,flac,libmp3lame,libopus,pcm_f32le,pcm_s16be,pcm_s16le,pcm_s24le,pcm_s32le,gif,mjpeg,png,rawvideo,wrapped_avframe,ass,ssa,mov_text,srt,subrip,text,webvtt
AUDIO_FILTERS=acompressor,afade,aformat,alimiter,amerge,amix,anull,aresample,aselect,asetnsamples,asetpts,asetrate,asplit,atempo,atrim,channelmap,concat,dynaudnorm,equalizer,highpass,loudnorm,lowpass,pan,silencedetect,silenceremove,volume,volumedetect
VIDEO_FILTERS=crop,format,fps,hflip,null,pad,palettegen,paletteuse,scale,select,setdar,setpts,setsar,split,thumbnail,tile,transpose,trim,vflip

(
  cd "$WORK/ffmpeg"
  PKG_CONFIG_LIBDIR="$PREFIX/lib/pkgconfig" ./configure \
    --prefix="$PREFIX" --target-os=android "${FFMPEG_ARCH[@]}" --enable-cross-compile \
    --cc="$CC" --cxx="$CXX" --host-cc="${HOST_CC:-gcc}" --ar="$AR" --ranlib="$RANLIB" --strip="$STRIP" \
    --nm="$TOOLCHAIN/bin/llvm-nm" --pkg-config=pkg-config --pkg-config-flags=--static \
    --extra-cflags="-I$PREFIX/include -ffunction-sections -fdata-sections" \
    --extra-ldflags="-L$PREFIX/lib -Wl,--gc-sections -Wl,--exclude-libs,ALL -Wl,-z,max-page-size=16384" \
    --enable-shared --disable-static --disable-debug --disable-doc --disable-ffplay \
    --disable-avdevice --disable-postproc --disable-hwaccels --disable-vulkan --disable-autodetect --enable-small \
    --enable-version3 --enable-zlib --enable-mbedtls --enable-libxml2 --enable-libmp3lame --enable-libopus \
    --disable-decoders --enable-decoder="$DECODERS" \
    --disable-encoders --enable-encoder="$ENCODERS" \
    --disable-demuxers --enable-demuxer="$DEMUXERS" \
    --disable-muxers --enable-muxer="$MUXERS" \
    --disable-protocols --enable-protocol="$PROTOCOLS" \
    --disable-filters --enable-filter="$AUDIO_FILTERS,$VIDEO_FILTERS" \
    || { tail -40 ffbuild/config.log; exit 1; }
  make -j "$JOBS"
  make install
)

mkdir -p "$OUT/$ABI/lib"
for program in ffmpeg ffprobe; do
  "$STRIP" -o "$OUT/$ABI/lib$program.so" "$PREFIX/bin/$program"
done
for library in "$PREFIX"/lib/lib*.so; do
  "$STRIP" -o "$OUT/$ABI/lib/$(basename "$library")" "$library"
done
ls -lR "$OUT/$ABI"
