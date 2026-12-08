import type { AppProps } from "next/app"
import Head from "next/head"
import { ApolloProvider } from "@apollo/client"
import { ChakraProvider } from "@chakra-ui/react"
import client from "../apollo-client"
import theme from "../theme"

function SlotwiseApp({ Component, pageProps }: AppProps) {
  return (
    <ApolloProvider client={client}>
      <ChakraProvider resetCSS theme={theme}>
        <Head>
          <title>Slotwise</title>
          <meta
            name="description"
            content="Parking lot management with multi-entrance slot allocation and time-based fees."
          />
          <meta name="viewport" content="width=device-width, initial-scale=1" />
        </Head>
        <Component {...pageProps} />
      </ChakraProvider>
    </ApolloProvider>
  )
}

export default SlotwiseApp
