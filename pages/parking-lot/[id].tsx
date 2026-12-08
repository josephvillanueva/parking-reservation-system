import { NextPage } from "next"
import { useRouter } from "next/router"
import { useState } from "react"
import { useQuery } from "@apollo/client"
import { Flex, SimpleGrid, Tag, Text, useDisclosure } from "@chakra-ui/react"

import client from "../../apollo-client"
import NavBar from "../../src/components/NavBar"
import { GET_PARKING_LOT_BY_ID } from "../../src/queries"
import { ParkingLotQuery } from "../../src/types"
import UnparkModal from "../../src/components/UnparkModal"
import ParkingSlotList from "../../src/components/ParkingSlotList"
import { withAuth } from "../../src/utils"

const parseLotId = (value: unknown): number | null => {
  const id = Number(value)
  return Number.isSafeInteger(id) && id > 0 ? id : null
}

const ParkingLot: NextPage = (props: any) => {
  const router = useRouter()
  const { id }: ParkingLotQuery = router.query
  const parkingLotId = parseLotId(id)
  const unparkModal = useDisclosure()
  const [parkingSlot, setParkingSlot] = useState<any>(null)
  const { data, refetch } = useQuery(GET_PARKING_LOT_BY_ID, {
    variables: { getParkingLotByIdId: parkingLotId },
    skip: parkingLotId === null,
  })
  const parkingSlots: any[] = data?.getParkingLotById?.parkingSlots ?? []
  const entryPoints: any[] = data?.getParkingLotById?.entryPoints ?? []

  const fetchParkingSlots = async () => {
    await refetch()
  }

  const renderEntryPoints = () => {
    return entryPoints.map((entryPoint, idx) => (
      <Tag borderRadius={12} key={idx} size={"lg"} px={6} py={4}>
        <Text textTransform="capitalize" textAlign="center" w="100%">
          {entryPoint.name.toUpperCase()}
        </Text>
      </Tag>
    ))
  }

  const onUnpark = (_parkingSlot: any) => {
    setParkingSlot(_parkingSlot)
    unparkModal.onOpen()
  }

  return (
    <>
      <NavBar fetchParkingSlots={fetchParkingSlots} me={props.me} />
      <Flex
        direction="column"
        justifyContent="center"
        px={{ base: 12, md: 24, lg: 36 }}
        pb={16}
        scrollBehavior="auto"
      >
        <SimpleGrid spacing={4} columns={6} minChildWidth="230px" mb={8}>
          {renderEntryPoints()}
        </SimpleGrid>
        <ParkingSlotList parkingSlots={parkingSlots} onUnpark={onUnpark} />
      </Flex>
      {parkingSlot ? (
        <UnparkModal
          fetchParkingSlots={fetchParkingSlots}
          parkingSlot={parkingSlot}
          isOpen={unparkModal.isOpen}
          onClose={unparkModal.onClose}
        />
      ) : null}
    </>
  )
}

export const getServerSideProps = withAuth(async (context: any) => {
  const notFound = { redirect: { destination: "/", permanent: false } }
  const parkingLotId = parseLotId(context.query.id)
  if (parkingLotId === null) return notFound

  try {
    const { data } = await client.query({
      query: GET_PARKING_LOT_BY_ID,
      variables: { getParkingLotByIdId: parkingLotId },
      fetchPolicy: "no-cache",
      context: { headers: { cookie: context.req.headers.cookie || "" } },
    })
    if (!data?.getParkingLotById) return notFound
  } catch (_) {
    return notFound
  }

  return { props: {} }
})

export default ParkingLot
