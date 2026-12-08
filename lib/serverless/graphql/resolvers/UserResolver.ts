import { Arg, Authorized, Ctx, Field, Mutation, ObjectType, Query, Resolver } from "type-graphql"
import { DomainError } from "../../domain/errors"
import { User } from "../../entities/User"
import { registerFirstOperator } from "../../infrastructure/operatorAccounts"
import {
  clearSessionCookie,
  hashPassword,
  needsRehash,
  setSessionCookie,
  verifyPassword,
} from "../../utils/security"
import type { GraphQLContext } from "../context"
import { requireUser } from "../context"

@ObjectType()
class FieldError {
  @Field()
  field!: string

  @Field()
  message!: string
}

@ObjectType()
class UserResponse {
  @Field(() => [FieldError], { nullable: true })
  errors?: FieldError[]

  @Field(() => User, { nullable: true })
  user?: User
}

@Resolver()
export class UserResolver {
  /** Open only until the first (operator) account exists. */
  @Mutation(() => User)
  registerUser(
    @Arg("firstName") firstName: string,
    @Arg("lastName") lastName: string,
    @Arg("username") username: string,
    @Arg("password") password: string,
    @Ctx() context: GraphQLContext
  ): Promise<User> {
    return registerFirstOperator(
      context.dataSource,
      { firstName, lastName, username, password },
      hashPassword
    )
  }

  @Mutation(() => UserResponse)
  async login(
    @Arg("username") username: string,
    @Arg("password") password: string,
    @Ctx() context: GraphQLContext
  ): Promise<UserResponse> {
    const users = context.dataSource.getRepository(User)
    const user = await users.findOne({ where: { username } })

    if (!user) {
      return { errors: [{ field: "username", message: "Username does not exist." }] }
    }
    if (!(await verifyPassword(password, user.password))) {
      return { errors: [{ field: "password", message: "Incorrect password." }] }
    }

    if (needsRehash(user.password)) {
      await users.update(user.userId, { password: await hashPassword(password) })
    }
    await setSessionCookie(context.req, context.res, user.userId)
    return { user }
  }

  @Mutation(() => Boolean)
  @Authorized()
  async logout(@Ctx() context: GraphQLContext): Promise<boolean> {
    await clearSessionCookie(context.req, context.res)
    return true
  }

  @Query(() => User, { nullable: true })
  me(@Ctx() context: GraphQLContext): Promise<User | null> | null {
    if (!context.userId) return null
    return context.dataSource.getRepository(User).findOne({ where: { userId: context.userId } })
  }

  @Query(() => User)
  @Authorized()
  getUser(@Arg("userId") userId: number, @Ctx() context: GraphQLContext): Promise<User> {
    if (requireUser(context) !== userId) throw new DomainError("FORBIDDEN", "Access denied")
    return context.dataSource.getRepository(User).findOneOrFail({ where: { userId } })
  }
}
