/** @bidirekt schema graphqlType=Status */
export enum PetStatus {
  Available = 'AVAILABLE',
  Sold = 'SOLD',
}

/** @bidirekt schema */
export interface PetArgs {
  /** @bidirekt graphql field scalar=ID */
  id: string
}

/** @bidirekt schema graphqlType=Pet */
export interface PetSummary {
  /** @bidirekt graphql field scalar=ID */
  id: string

  /** @bidirekt field */
  status: PetStatus
}

/** @bidirekt schema name=PetNickname graphqlType=Pet */
export interface Nickname {
  /** @bidirekt field */
  nickname: string
}

/**
 * @bidirekt graphql consumes petstore_api query pet
 * @bidirekt arguments PetArgs
 * @bidirekt returns PetSummary?
 */
export function pet(id: string) {
  return id
}

/**
 * @bidirekt graphql consumes petstore_api query pet
 * @bidirekt arguments PetArgs
 * @bidirekt returns PetNickname?
 */
export function nickname(id: string) {
  return id
}

/**
 * @bidirekt graphql consumes petstore_api query petCount
 * @bidirekt returns scalar:Int
 */
export function petCount() {}
