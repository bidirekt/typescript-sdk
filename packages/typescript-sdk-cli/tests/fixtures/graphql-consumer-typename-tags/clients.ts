/** @bidirekt schema */
export interface SearchHit {
  /** @bidirekt field */
  __typename: 'Pet' | 'Toy'
}

/**
 * @bidirekt graphql consumes petstore_api query search
 * @bidirekt returns SearchHit[]
 */
export function search() {}
