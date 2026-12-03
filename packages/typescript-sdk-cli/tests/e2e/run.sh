#!/bin/sh
# Generates every success fixture into its contracts/ and publishes it, with the *.graphqls beside it, to a throwaway broker, one participant per fixture.
# Proves the broker accepts what generate writes, then checks GraphQL consumers against a subgraph's SDL.
# COMPOSE_PROJECT_NAME picks the compose project (default typescript-sdk-e2e).
set -eu

dir=$(cd "$(dirname "$0")" && pwd)
fixtures=$(cd "$dir/../fixtures" && pwd)
generate=$(cd "$dir/../../src" && pwd)/cli.ts
project=${COMPOSE_PROJECT_NAME:-typescript-sdk-e2e}

compose() {
  docker compose -p "$project" -f "$dir/compose.yaml" "$@"
}

cli() {
  compose run --rm -T cli "$@" 2>&1 </dev/null
}

failed=0
cleanup() {
  # compose.yaml requires E2E_WORKSPACE; unset means mktemp failed, so nothing was created.
  [ -n "${E2E_WORKSPACE:-}" ] || return 0
  if [ "$failed" != 0 ]; then
    compose logs broker
  fi
  compose down -v --remove-orphans
  rm -rf "$E2E_WORKSPACE"
}
trap 'failed=$?; cleanup' EXIT
# dash and busybox ash skip the EXIT trap when a signal kills the shell.
trap 'exit 1' HUP INT TERM

E2E_WORKSPACE=$(mktemp -d)
export E2E_WORKSPACE
cp -R "$fixtures"/. "$E2E_WORKSPACE"

# generate resolves @bidirekt/typescript-sdk from its build, as the unit tests' pretest does.
npm run build --prefix "$dir/../../../.." --workspace @bidirekt/typescript-sdk >/dev/null

compose up -d --wait

# docker compose run reads all of a stdin that is not a terminal, such as a script piped to sh.
BIDIREKT_API_KEY=$(compose run --rm -T setup </dev/null)
export BIDIREKT_API_KEY

# Names the participant of the fixture $1: the fixture name, cut to the broker's 42-character limit with a checksum that keeps it unique.
participant_for() {
  if [ ${#1} -le 42 ]; then
    printf '%s' "$1"
    return
  fi
  head=$(printf '%s' "$1" | cut -c1-31)
  printf '%s-%s' "${head%-}" "$(printf '%s' "$1" | cksum | cut -d' ' -f1)"
}

# Generates the fixture's contracts/generated.yaml, then publishes from the fixture's folder: contracts/ alone, or with the subgraph's SDL.
publish() {
  fixture=$1
  shift
  (cd "$E2E_WORKSPACE/$fixture" && node "$generate" generate 2>&1) || return
  schemas=$(cd "$E2E_WORKSPACE/$fixture" && ls -- *.graphqls 2>/dev/null) || true
  if [ -n "$schemas" ]; then
    set -- contracts/ $schemas "$@"
  fi
  compose run --rm -T -w "/workspace/$fixture" cli publish "$@" 2>&1 </dev/null
}

published=0
rejected=0
for expected in "$fixtures"/*/expected.yaml; do
  fixture=$(basename "$(dirname "$expected")")
  participant=$(participant_for "$fixture")

  if output=$(cli create-participant "$participant") &&
    output=$(publish "$fixture" --participant "$participant" --version 1); then
    published=$((published + 1))
    echo "ok $fixture"
  else
    rejected=$((rejected + 1))
    echo "FAIL $fixture"
    printf '%s\n' "$output" | sed 's/^/  /'
  fi
done

echo "$published published, $rejected rejected"
[ "$rejected" = 0 ]

provider=graphql-graph-only
consumer=graphql-consumer-handlers
consumer_participant=$(participant_for "$consumer")
if ! output=$(cli create-environment production) ||
  ! output=$(cli create-participant petstore_api) ||
  ! output=$(publish "$provider" --participant petstore_api --version 1) ||
  ! output=$(cli record-deployment petstore_api --version 1 --environment production); then
  echo "FAIL deploy $provider as petstore_api"
  printf '%s\n' "$output" | sed 's/^/  /'
  exit 1
fi

if output=$(cli can-i-deploy "$consumer_participant" --version 1 --environment production); then
  echo "FAIL $consumer can be deployed against $provider"
  printf '%s\n' "$output" | sed 's/^/  /'
  exit 1
fi

expected_break="$consumer_participant 1 cannot be deployed to production

petstore_api (1, deployed):
  Pet.name — $consumer_participant doesn't accept null, but petstore_api may provide null (3 places)
    → $consumer_participant: handle null in the code, then mark it nullable
    → petstore_api: stop providing null there
      · mutation adoptPet returns at \"\$.name\"
      · query pet returns at \"\$.name\"
      · query pets returns at \"\$[].name\""
case $output in
  *"$expected_break"*)
    echo "ok $consumer cannot be deployed against $provider"
    ;;
  *)
    echo "FAIL $consumer against $provider: expected the break"
    printf '%s\n' "$expected_break" | sed 's/^/  /'
    echo "got"
    printf '%s\n' "$output" | sed 's/^/  /'
    exit 1
    ;;
esac

enum_consumer=graphql-returns-enum
enum_participant=$(participant_for "$enum_consumer")
if output=$(cli can-i-deploy "$enum_participant" --version 1 --environment production); then
  echo "FAIL $enum_consumer can be deployed against $provider"
  printf '%s\n' "$output" | sed 's/^/  /'
  exit 1
fi

# The block's title is the root field's coordinate, Query.status, never the consumer's schema StatusOrNull; the type the consumer reads is Status.
expected_enum_break="Query.status — $enum_participant reads it as Status, but petstore_api provides String
    → $enum_participant: read it as String
    → petstore_api: provide it as Status there
      · query status returns at \"\$\""
case $output in
  *"as StatusOrNull"*)
    echo "FAIL $enum_consumer against $provider: the break names the type StatusOrNull"
    printf '%s\n' "$output" | sed 's/^/  /'
    exit 1
    ;;
  *"$expected_enum_break"*)
    echo "ok $enum_consumer cannot be deployed against $provider"
    ;;
  *)
    echo "FAIL $enum_consumer against $provider: expected the break"
    printf '%s\n' "$expected_enum_break" | sed 's/^/  /'
    echo "got"
    printf '%s\n' "$output" | sed 's/^/  /'
    exit 1
    ;;
esac

joined_consumer=graphql-type-names
joined_participant=$(participant_for "$joined_consumer")
if output=$(cli can-i-deploy "$joined_participant" --version 1 --environment production); then
  echo "FAIL $joined_consumer can be deployed against $provider"
  printf '%s\n' "$output" | sed 's/^/  /'
  exit 1
fi

# Two handlers read query pet: only the one reading nickname, which the provider lacks, breaks; the declared type names Pet, ID and Int match.
expected_joined_break="petstore_api (1, deployed):
  PetNickname.nickname — $joined_participant reads it, but petstore_api doesn't provide it
    → $joined_participant: stop reading it
    → petstore_api: provide it
      · query pet returns at \"\$.nickname\""
case $output in
  *PetSummary* | *PetArgs* | *Query.petCount*)
    echo "FAIL $joined_consumer against $provider: a handler that reads only provided types and fields breaks"
    printf '%s\n' "$output" | sed 's/^/  /'
    exit 1
    ;;
  *"$expected_joined_break"*)
    echo "ok $joined_consumer cannot be deployed against $provider"
    ;;
  *)
    echo "FAIL $joined_consumer against $provider: expected the break"
    printf '%s\n' "$expected_joined_break" | sed 's/^/  /'
    echo "got"
    printf '%s\n' "$output" | sed 's/^/  /'
    exit 1
    ;;
esac

typename_consumer=graphql-consumer-typename
typename_participant=$(participant_for "$typename_consumer")
if ! output=$(cli can-i-deploy "$typename_participant" --version 1 --environment production); then
  echo "FAIL $typename_consumer cannot be deployed against $provider"
  printf '%s\n' "$output" | sed 's/^/  /'
  exit 1
fi
echo "ok $typename_consumer can be deployed against $provider"

renamed_provider=graphql-graph-renamed-type
if ! output=$(publish "$renamed_provider" --participant petstore_api --version 2) ||
  ! output=$(cli record-deployment petstore_api --version 2 --environment production); then
  echo "FAIL deploy $renamed_provider as petstore_api"
  printf '%s\n' "$output" | sed 's/^/  /'
  exit 1
fi

if output=$(cli can-i-deploy "$typename_participant" --version 1 --environment production); then
  echo "FAIL $typename_consumer can be deployed against $renamed_provider"
  printf '%s\n' "$output" | sed 's/^/  /'
  exit 1
fi

expected_typename_break="petstore_api (2, deployed):
  SearchHit.__typename — $typename_participant reads \"Pet\", but petstore_api doesn't provide it
    → $typename_participant: stop reading \"Pet\"
    → petstore_api: provide \"Pet\" there
      · query search returns at \"\$[].__typename\" (petstore_api: SearchResult.__typename)"
case $output in
  *"$expected_typename_break"*)
    echo "ok $typename_consumer cannot be deployed against $renamed_provider"
    ;;
  *)
    echo "FAIL $typename_consumer against $renamed_provider: expected the break"
    printf '%s\n' "$expected_typename_break" | sed 's/^/  /'
    echo "got"
    printf '%s\n' "$output" | sed 's/^/  /'
    exit 1
    ;;
esac
