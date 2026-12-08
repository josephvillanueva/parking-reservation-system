import "reflect-metadata"
import { ApolloServer } from "@apollo/server"
import { startServerAndCreateNextHandler } from "@as-integrations/next"
import type { NextApiRequest, NextApiResponse } from "next"
import { buildSchema } from "type-graphql"

import { ParkingService } from "../../../lib/serverless/application/ParkingService"
import { serverConfig } from "../../../lib/serverless/config"
import type { GraphQLContext } from "../../../lib/serverless/graphql/context"
import { createFormatError, unexpectedErrorLogger } from "../../../lib/serverless/graphql/errors"
import { ParkingLotResolver } from "../../../lib/serverless/graphql/resolvers/ParkingLotResolver"
import { UserResolver } from "../../../lib/serverless/graphql/resolvers/UserResolver"
import { VehicleResolver } from "../../../lib/serverless/graphql/resolvers/VehicleResolver"
import { getDataSource } from "../../../lib/serverless/infrastructure/dataSource"
import { TypeOrmUnitOfWork } from "../../../lib/serverless/infrastructure/TypeOrmParkingStore"
import { getSessionUserId } from "../../../lib/serverless/utils/security"

// NODE_ENV is fixed by Next.js at build time; the rest of the server
// configuration is validated on the first request (lib/serverless/config.ts).
const isProduction = process.env.NODE_ENV === "production"

const apolloServer = new ApolloServer<GraphQLContext>({
  schema: await buildSchema({
    resolvers: [UserResolver, ParkingLotResolver, VehicleResolver],
    authChecker: ({ context }: { context: GraphQLContext }) => Boolean(context.userId),
  }),
  introspection: !isProduction,
  csrfPrevention: true,
  formatError: createFormatError(isProduction),
  plugins: [unexpectedErrorLogger],
})

const graphqlHandler = startServerAndCreateNextHandler<NextApiRequest, GraphQLContext>(
  apolloServer,
  {
    context: async (req, res) => {
      serverConfig() // Fails fast, listing every invalid variable at once.
      const dataSource = await getDataSource()
      return {
        req,
        res,
        userId: await getSessionUserId(req, res),
        dataSource,
        parking: new ParkingService(new TypeOrmUnitOfWork(dataSource)),
      }
    },
  }
)

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method === "OPTIONS") {
    res.setHeader("Allow", "POST, OPTIONS")
    return res.status(204).end()
  }

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST, OPTIONS")
    return res.status(405).send("Method not allowed")
  }

  return graphqlHandler(req, res)
}
