import { compareLocations } from '../../contract.ts'
import type { SourceLocation } from '../../contract.ts'
import type { Diagnostic } from '../../diagnostic.ts'
import type { MergedBlock, SideBlock } from '../../../protocols.ts'
import type { Graph, GraphqlBlock, Operation, SchemaUse } from './contract.ts'

type Conflict = {
  message: string
  first: SourceLocation
  other: SourceLocation
}

export function sideBlocksToMerged(
  sideBlocks: Array<SideBlock<GraphqlBlock>>,
): MergedBlock<GraphqlBlock> {
  const [{ provider }] = sideBlocks
  const errors = new Map<string, Diagnostic>()
  const addConflict = ({ message, first, other }: Conflict): void => {
    for (const location of [first, other]) {
      errors.set(`${location.file}:${location.line} ${message}`, {
        message,
        location,
      })
    }
  }
  const blocks = sideBlocks.map(({ block }) => block)
  const block: GraphqlBlock = { operations: [] }
  if (provider === undefined) {
    block.graph = graphsToMerged(
      blocks.flatMap(({ graph }) => graph ?? []),
      addConflict,
    )
  } else {
    block.operations = operationsToMerged(
      blocks.flatMap(({ operations }) => operations),
    )
  }
  return { block, errors: [...errors.values()] }
}

function graphsToMerged(
  graphs: Array<Graph>,
  addConflict: (conflict: Conflict) => void,
): Graph {
  const [first, ...others] = [...graphs].sort((a, b) =>
    compareLocations(a.location, b.location),
  )
  for (const other of others) {
    if (other.name !== first.name) {
      addConflict({
        message: `the graph is declared as "${first.name}" and "${other.name}": declare one graph name in every @BidirektGraph`,
        first: first.location,
        other: other.location,
      })
    }
  }
  return first
}

function operationsToMerged(operations: Array<Operation>): Array<Operation> {
  return [...Map.groupBy(operations, operationToKey).values()].map((group) => ({
    ...group[0],
    arguments: usesToDistinct(
      group.flatMap((operation) => operation.arguments),
    ),
    returns: usesToDistinct(group.flatMap(({ returns }) => returns)),
  }))
}

function usesToDistinct<TUse extends SchemaUse | null>(
  uses: Array<TUse>,
): Array<TUse> {
  return [...Map.groupBy(uses, (use) => use?.schema).values()].map(
    ([first]) => first,
  )
}

function operationToKey(operation: Operation): string {
  return JSON.stringify([operation.kind, operation.name])
}
