import {
  BidirektField,
  BidirektGraphqlConsumer,
  BidirektGraphqlField,
  BidirektSchema,
} from '@bidirekt/typescript-sdk'

@BidirektSchema()
export class PetArgs {
  @BidirektGraphqlField({ scalar: 'ID' })
  id: string
}

@BidirektSchema({ graphqlType: 'Pet' })
export class PetSummary {
  @BidirektGraphqlField({ scalar: 'ID' })
  id: string

  @BidirektField()
  name: string | null
}

@BidirektSchema({ name: 'PetNickname', graphqlType: 'Pet' })
export class Nickname {
  @BidirektField()
  nickname: string
}

export class PetstoreClient {
  @BidirektGraphqlConsumer({
    provider: 'petstore_api',
    query: 'pet',
    arguments: PetArgs,
    returns: { nullable: PetSummary },
  })
  pet(id: string) {
    return id
  }

  @BidirektGraphqlConsumer({
    provider: 'petstore_api',
    query: 'pet',
    arguments: PetArgs,
    returns: { nullable: Nickname },
  })
  nickname(id: string) {
    return id
  }

  @BidirektGraphqlConsumer({ provider: 'petstore_api', query: 'petCount', returns: { scalar: 'Int' } })
  petCount() {}
}
