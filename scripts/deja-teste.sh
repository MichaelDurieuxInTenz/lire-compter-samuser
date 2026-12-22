#!/bin/bash
# La série complète de tests est-elle déjà passée sur ce contenu exact ? Appelé par production.yml, avec DEPOT
# (propriétaire/nom), COMMIT et GH_TOKEN. Écrit « fait=true » ou « fait=false » dans GITHUB_OUTPUT.
#
# Compte seulement une série lancée à la main dans ce dépôt (ci.yml, « complet »), dont le travail « série
# complète verte » a réussi, sur un commit qui a le même arbre git : pas un octet de différence, ni dans l'app,
# ni dans les tests, ni dans les workflows. Une panne de l'API arrête le script : production.yml refait alors tout.
set -euo pipefail

arbre() { gh api "repos/$DEPOT/git/commits/$1" --jq .tree.sha; }
repondre() { echo "$2"; echo "fait=$1" >> "${GITHUB_OUTPUT:-/dev/stdout}"; exit 0; }

voulu=$(arbre "$COMMIT")
series=$(gh api "repos/$DEPOT/actions/workflows/ci.yml/runs?event=workflow_dispatch&status=success&per_page=30" \
  --jq '.workflow_runs[] | "\(.id) \(.head_sha)"')

while read -r id commit; do
  [ -n "$id" ] || continue
  # un commit effacé depuis (branche supprimée) ne compte pas
  [ "$(arbre "$commit" 2>/dev/null || true)" = "$voulu" ] || continue
  verte=$(gh api "repos/$DEPOT/actions/runs/$id/jobs?per_page=100" \
    --jq '[.jobs[] | select(.name == "série complète verte" and .conclusion == "success")] | length')
  [ "$verte" -gt 0 ] && repondre true "Même contenu que la série complète verte $id ($commit) : elle n'est pas refaite."
done <<< "$series"

repondre false "Aucune série complète verte sur ce contenu ($voulu) : elle est lancée."
