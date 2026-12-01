import { Pair, Scalar, YAMLMap, YAMLSeq } from 'yaml'
import type {
  GraphqlBlock,
  Operation,
  SchemaUse,
} from '../../../model/protocols/graphql/contract.ts'
import { compareBytes } from '../../contract-to-yaml.ts'

const operationKinds = ['query', 'mutation'] as const

export function blockToYaml(block: GraphqlBlock): YAMLMap {
  const graphql = new YAMLMap()
  if (block.graph !== undefined) {
    graphql.add(new Pair('graph', block.graph.name))
  }
  const byKind = Map.groupBy(block.operations, ({ kind }) => kind)
  for (const kind of operationKinds) {
    const operations = byKind.get(kind)
    if (operations === undefined) {
      continue
    }
    const fields = new YAMLMap()
    const sorted = [...operations].sort((a, b) => compareBytes(a.name, b.name))
    for (const operation of sorted) {
      fields.add(new Pair(operation.name, operationToYaml(operation)))
    }
    graphql.add(new Pair(kind, fields))
  }
  return graphql
}

function operationToYaml(operation: Operation): YAMLMap {
  const field = new YAMLMap()
  if (operation.arguments.some((use) => use !== null)) {
    field.add(new Pair('arguments', usesToYaml(operation.arguments)))
  }
  field.add(new Pair('returns', usesToYaml(operation.returns)))
  return field
}

function usesToYaml(uses: Array<SchemaUse | null>): Scalar | YAMLSeq {
  const schemas: Array<string | null> = uses
    .flatMap((use) => use?.schema ?? [])
    .sort(compareBytes)
  if (uses.includes(null)) {
    schemas.unshift(null)
  }
  if (schemas.length === 1) {
    return new Scalar(schemas[0])
  }
  const list = new YAMLSeq()
  list.flow = true
  list.items = schemas.map((schema) => new Scalar(schema))
  return list
}
