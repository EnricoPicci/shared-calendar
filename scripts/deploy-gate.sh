# shellcheck shell=bash disable=SC2034 # sourced: the variables set here are used by the caller
# The deploy gate's checks (docs/ARCHITECTURE.md section 8.1), sourced by the two deploy scripts,
# backend/scripts/deploy.sh and frontend/scripts/deploy.sh, so that both refuse for the same
# reasons, in the same words. Two stamps, each written by a run that passed:
#
#   backend/.verify-ok   <commit hash> <epoch seconds> <clean|dirty>          by npm run verify
#   frontend/.walk-ok    <commit hash> <epoch seconds> clean <base|release>   by a green walk
#
#   deploy_gate <path of backend/.verify-ok>
#   walk_gate <path of frontend/.walk-ok> <the base it must name> <the command that writes it>
#
# Each returns only if the deploy may go on: the stamp exists, is younger than 30 minutes, was
# written on a clean tree, and the tree is still clean (a deploy packages the files on disk, not
# the commit, so uncommitted changes would ship untested); and it names the current commit, or
# one before it whose change up to the current commit holds only documents and tests, which are
# never deployed (scripts/lane.mjs, docs/TEST_LEVELS_PLAN.md section 4.3). walk_gate also asks
# that the walk was walked against the base given (the commit of the latest release, for the
# walk of a change since it), unless it was the release's walk, which holds every change. git
# status looks at the whole repository, whichever folder the caller stands in. Otherwise each
# prints the reason and the command that gives a stamp, and exits 1.
#
# On return, gate_age_minutes and gate_head (the commit the stamp names, 12 characters) say what
# was found, for the caller's own line.
#
# Portable: bash 3.2 and BSD tools (macOS) as well as Linux.

# stamp_gate <stamp> <what passed, in words> <the command that writes it> <the stamp's format>
# <its third field's pattern> [<the base>]: the checks both gates share.
stamp_gate() {
  local stamp=$1 what=$2 command=$3 format=$4 tree_pattern=$5 want_base=${6:-} max_age_seconds=1800
  local stamp_head stamp_time stamp_tree stamp_base age head why

  refuse() {
    echo "Deploy refused: $*" >&2
    echo "Run $command on a clean, committed tree, then deploy within 30 minutes." >&2
    exit 1
  }

  [[ -f "$stamp" ]] || refuse "$stamp is missing: $what has not passed since its last start."

  read -r stamp_head stamp_time stamp_tree stamp_base < "$stamp" || true
  if [[ ! "${stamp_head:-}" =~ ^[0-9a-f]{40}$ || ! "${stamp_time:-}" =~ ^[0-9]+$ ||
        ! "${stamp_tree:-}" =~ $tree_pattern ]] ||
     { [[ -n "$want_base" ]] && [[ ! "${stamp_base:-}" =~ ^([0-9a-f]{40}|release)$ ]]; }; then
    refuse "$stamp is not in the format '$format'."
  fi

  age=$(( $(date +%s) - stamp_time ))
  if (( age > max_age_seconds )); then
    refuse "$what passed $(( age / 60 )) minutes ago; the limit is $(( max_age_seconds / 60 ))."
  fi

  head=$(git rev-parse HEAD)
  if [[ "$stamp_head" != "$head" ]]; then
    why=$(node "$(git rev-parse --show-toplevel)/scripts/lane.mjs" stamp "$stamp_head") ||
      refuse "$what passed on commit ${stamp_head:0:12}, but $why"
  fi

  if [[ "$stamp_tree" == dirty ]]; then
    refuse "$what ran on uncommitted changes, which commit ${stamp_head:0:12} does not contain."
  fi

  if [[ -n "$want_base" && "$stamp_base" != release && "$stamp_base" != "$want_base" ]]; then
    if [[ "$want_base" == release ]]; then
      refuse "$what walked the change since ${stamp_base:0:12}; this release asks for the release's walk."
    fi
    refuse "$what was walked against ${stamp_base:0:12}, not against ${want_base:0:12}, the latest release."
  fi

  if [[ -n "$(git status --porcelain)" ]]; then
    refuse "the working tree has uncommitted changes (git status), which would be deployed untested."
  fi

  gate_age_minutes=$(( age / 60 ))
  gate_head=${stamp_head:0:12}
}

deploy_gate() {
  stamp_gate "$1" "verify" "DYNAMODB_PORT=<port> npm run verify -w backend (local stack up)" \
    "<commit> <epoch seconds> <clean|dirty>" '^(clean|dirty)$'
}

walk_gate() {
  stamp_gate "$1" "the walk" "DYNAMODB_PORT=<port> $3 (local stack and page running)" \
    "<commit> <epoch seconds> clean <base commit|release>" '^clean$' "$2"
}
