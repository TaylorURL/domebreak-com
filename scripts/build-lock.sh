# Sourced by build-dist.sh and ship-dist.sh. Both replace the code on the same Windows computer, so one runs at
# a time. The system drops the lock when the script and everything it started have ended, even after a crash.
# It holds on this computer only: a build started from another one is not seen.
take_build_lock() {
  local lock="$HOME/.domebreak-build.lock"
  exec 9>>"$lock"
  if ! perl -e 'use Fcntl ":flock"; open(my $f, ">>&=", 9) or die $!; exit(flock($f, LOCK_EX | LOCK_NB) ? 0 : 1)'; then
    echo "Another DomeBreak build is running: $(cat "$lock")" >&2
    exit 1
  fi
  echo "process $$ on $(hostname), started $(date '+%Y-%m-%d %H:%M:%S')" >"$lock"
}
