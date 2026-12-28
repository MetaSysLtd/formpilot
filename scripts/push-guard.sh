#!/bin/sh
# One push every 2 days per project (owner rule, 29 December 2026). Refuses anything sooner.
#
#   git runs this as the pre-push hook. --install puts it there (SessionStart in .claude/settings.json).
#   --tool judges a Claude tool call that would reach GitHub another way (PreToolUse in .claude/settings.json).
#
# Sooner, only when the owner said in the chat to push now, or to push that fix:
#   PUSH_OK="<his words>" git push origin main        (merging a pull request: put "he asked" in the commit message)
# Cloud sessions keep unfinished work safe on a branch named save/<topic>, which builds nothing. No pull request.
GAP=172800

common=$(git rev-parse --git-common-dir 2>/dev/null) || exit 0
stamp="$common/last-push"

last_push() {
  ref=$(git symbolic-ref -q refs/remotes/origin/HEAD 2>/dev/null)
  if [ -z "$ref" ]; then
    for b in main master; do git rev-parse -q --verify "refs/remotes/origin/$b" >/dev/null && ref="refs/remotes/origin/$b" && break; done
  fi
  t=0
  # A robot's own commits (a scheduled article, Dependabot) do not start the clock.
  [ -n "$ref" ] && t=$(git log -30 --format='%ct %an' "$ref" 2>/dev/null | grep -v '\[bot\]' | head -1 | cut -d' ' -f1)
  # The stamp counts only when that push really arrived; a refused one may be tried again.
  s=0; sent=""
  [ -r "$stamp" ] && read -r s sent < "$stamp"
  [ -n "$sent" ] && [ -n "$(git branch -r --contains "$sent" 2>/dev/null)" ] || s=0
  [ "${s:-0}" -gt "${t:-0}" ] && t=$s
  echo "${t:-0}"
}

# Prints why it must wait, or nothing.
too_soon() {
  left=$(( $(last_push) + GAP - $(date +%s) ))
  [ "$left" -gt 0 ] && echo "The last push was less than 2 days ago; the next one is allowed in about $(( (left + 3599) / 3600 )) hours. Keep the work committed locally: it goes out together with the rest. Sooner only if the owner told you in this chat to push now: PUSH_OK=\"<his words>\" git push. If the live site is broken, ask him first."
}

case "$1" in
  --install)
    [ -n "$(git config core.hooksPath)" ] && exit 0
    mkdir -p "$common/hooks"
    hook="$common/hooks/pre-push"
    if [ ! -e "$hook" ] || grep -q 'One push every 2 days' "$hook"; then cp "$0" "$hook" && chmod +x "$hook"; fi
    exit 0 ;;
  --tool)
    call=$(cat)
    case "$call" in
      *"he asked"*|*PUSH_OK=*) exit 0 ;;
      *merge_pull_request*|*push_files*|*create_or_update_file*) ;;
      *) echo "$call" | grep -Eq 'git [^&|;]*push[^&|;]*--no-verify|pulls/[^ /]+/merge|gh pr merge' || exit 0 ;;
    esac
    why=$(too_soon)
    [ -n "$why" ] && { echo "Not pushed. $why" >&2; exit 2; }
    exit 0 ;;
esac

# pre-push: git gives one line per branch: <local ref> <local sha> <remote ref> <remote sha>
real=""
while read -r _ sha ref _; do
  case "$sha" in ''|*[!0]*) ;; *) continue ;; esac
  case "$ref" in refs/heads/save/*|'') ;; *) real=$sha ;; esac
done
[ -z "$real" ] && exit 0
if [ "${#PUSH_OK}" -lt 4 ]; then
  why=$(too_soon)
  [ -n "$why" ] && { printf '\nPUSH BLOCKED. %s\n\n' "$why" >&2; exit 1; }
fi
echo "$(date +%s) $real" > "$stamp"
exit 0
