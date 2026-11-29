import {
  BidirektField,
  BidirektGraphqlConsumer,
  BidirektSchema,
} from '@bidirekt/typescript-sdk'

@BidirektSchema()
export class SearchHit {
  @BidirektField()
  __typename: 'Pet' | 'Toy'
}

export class SearchClient {
  @BidirektGraphqlConsumer({ provider: 'petstore_api', query: 'search', returns: [SearchHit] })
  search() {}
}
