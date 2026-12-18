#!/bin/sh
set -eu

project_dir=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
source_dir="$project_dir/assets/audio/source"
output_dir="$project_dir/public/audio/instruments"

mkdir -p "$output_dir"

render_sample() {
  source_file=$1
  start_time=$2
  duration=$3
  pitch_ratio=$4
  output_file=$5

  ffmpeg -hide_banner -loglevel error -y \
    -ss "$start_time" -t "$duration" -i "$source_dir/$source_file" \
    -af "aformat=channel_layouts=mono,rubberband=pitch=$pitch_ratio,afade=t=in:st=0:d=0.015,afade=t=out:st=0.85:d=0.15,loudnorm=I=-18:LRA=7:TP=-1.5" \
    -ar 44100 -ac 1 -codec:a libmp3lame -q:a 3 \
    "$output_dir/$output_file"
}

render_xiao_sample() {
  ffmpeg -hide_banner -loglevel error -y \
    -ss 31.05 -t 1.65 -i "$source_dir/xiao_performance_CC-BY-4.0_preview.mp3" \
    -af "aformat=channel_layouts=mono,rubberband=pitch=1.05,dynaudnorm=f=75:g=7:p=0.95:m=5,highpass=f=90,lowpass=f=7200,afade=t=in:st=0:d=0.06,afade=t=out:st=1.45:d=0.20,loudnorm=I=-20:LRA=4:TP=-2" \
    -ar 44100 -ac 1 -codec:a libmp3lame -q:a 3 \
    "$output_dir/xiao-fs4.mp3"
}

# Base notes selected from the licensed source recordings.  These explicit
# windows make the build reproducible and leave every source file untouched.
render_sample 'guzheng_single_note_CC0_preview.mp3' 0.05 1.00 1.681793 'guzheng-fs4.mp3'
render_sample 'pipa_sound_CC-BY-SA-4.0.ogg' 2.55 1.00 1.122462 'pipa-fs4.mp3'
render_sample 'zhongruan_CC-BY-SA-4.0.ogg' 0.05 1.20 1.414214 'daruan-cs3.mp3'
render_sample 'sheng_chromatic_scale_CC0.ogg' 1.55 0.55 1.000000 'sheng-fs4.mp3'
render_xiao_sample
render_sample 'stone_chime_CC0_placeholder.mp3' 1.65 1.50 1.000000 'qing-c5-placeholder.mp3'
