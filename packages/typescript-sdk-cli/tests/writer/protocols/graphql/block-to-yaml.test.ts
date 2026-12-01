import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { Document } from 'yaml'
import type { SourceLocation } from '../../../../src/model/contract.ts'
import type {
  GraphqlBlock,
  Operation,
  SchemaUse,
} from '../../../../src/model/protocols/graphql/contract.ts'
import { blockToYaml } from '../../../../src/writer/protocols/graphql/block-to-yaml.ts'

const at: SourceLocation = { file: 'src/clients.ts', line: 1 }

function schemaToUse(schema: string | null): SchemaUse | null {
  if (schema === null) {
    return null
  }
  return { schema, location: at }
}

function operation(
  kind: Operation['kind'],
  name: string,
  returns: Array<string>,
  argumentsSchemas: Array<string | null> = [null],
): Operation {
  return {
    kind,
    name,
    arguments: argumentsSchemas.map(schemaToUse),
    returns: returns.map((schema) => ({ schema, location: at })),
    location: at,
  }
}

function blockToText(block: GraphqlBlock): string {
  return new Document(blockToYaml(block)).toString({
    flowCollectionPadding: false,
    nullStr: '~',
  })
}

describe('blockToYaml', () => {
  it('writes the queries, then the mutations, each by name', () => {
    assert.equal(
      blockToText({
        operations: [
          operation('mutation', 'adoptPet', ['Pet']),
          operation('query', 'pets', ['PetList']),
          operation('query', 'pet', ['MaybePet'], ['PetArgs']),
          operation('mutation', 'deletePet', ['Boolean']),
        ],
      }),
      `query:
  pet:
    arguments: PetArgs
    returns: MaybePet
  pets:
    returns: PetList
mutation:
  adoptPet:
    returns: Pet
  deletePet:
    returns: Boolean
`,
    )
  })

  it('writes the schemas of several handlers as a list, byte-sorted, with no arguments first', () => {
    assert.equal(
      blockToText({
        operations: [
          operation(
            'query',
            'pet',
            ['PetName', 'MaybePet', 'PetId'],
            ['PetByNameArgs', null, 'PetArgs'],
          ),
        ],
      }),
      `query:
  pet:
    arguments: [~, PetArgs, PetByNameArgs]
    returns: [MaybePet, PetId, PetName]
`,
    )
  })

  it('writes the graph', () => {
    assert.equal(
      blockToText({
        operations: [],
        graph: { name: 'petstore_graph', location: at },
      }),
      'graph: petstore_graph\n',
    )
  })
})
