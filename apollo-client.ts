import { ApolloClient, HttpLink, InMemoryCache } from "@apollo/client"

const URI = process.env.NEXT_PUBLIC_GRAPHQL_URL

const client = new ApolloClient({
  link: new HttpLink({ uri: URI, credentials: "include" }),
  cache: new InMemoryCache(),
})

export default client
