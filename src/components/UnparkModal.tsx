import React, { useEffect, useState } from "react"
import { useLazyQuery, useMutation } from "@apollo/client"
import {
  Button,
  Modal,
  ModalOverlay,
  ModalContent,
  ModalHeader,
  ModalCloseButton,
  ModalBody,
  ModalFooter,
  Text,
  Box,
  Flex,
  Alert,
  AlertIcon,
  useToast,
  Spinner,
} from "@chakra-ui/react"
import DatePicker from "react-datepicker"
import "react-datepicker/dist/react-datepicker.css"
import { Form, Formik } from "formik"
import { UNPARK } from "../mutations"
import CustomDateInput from "./CustomDateInput"
import moment from "moment"
import { currencyFormat } from "../utils"
import { ParkingType } from "../types"
import { GET_FEE_TO_PAY } from "../queries"

interface UnparkModalProps {
  fetchParkingSlots?: () => Promise<void>
  parkingSlot: any
  isOpen: boolean
  onClose: () => void
}

const UnparkModal: React.FC<UnparkModalProps> = ({
  fetchParkingSlots,
  parkingSlot,
  isOpen,
  onClose,
}) => {
  const toast = useToast()
  const [unpark] = useMutation(UNPARK)
  const [getFee, { loading, data }] = useLazyQuery(GET_FEE_TO_PAY, {
    fetchPolicy: "no-cache",
  })
  const [checkOutTime, setCheckOutTime] = useState<Date | null>(new Date())
  const [errorMessage, setErrorMessage] = useState<string>("")
  const vehicle = parkingSlot?.vehicle

  useEffect(() => {
    if (vehicle?.lastCheckInTime) {
      setCheckOutTime(new Date(vehicle.lastCheckInTime))
    }
    setErrorMessage("")
  }, [vehicle])

  useEffect(() => {
    if (vehicle && checkOutTime) {
      getFee({
        variables: { id: parseInt(vehicle.id), checkOutTime },
      }).catch(() => setErrorMessage("Could not calculate the fee."))
    }
  }, [vehicle, checkOutTime, getFee])

  const getFeeDisplay = () => {
    if (loading) {
      return <Spinner size="sm" />
    }
    if (data && data.getFeeToPay) {
      return `P${currencyFormat(data.getFeeToPay)}`
    }
    return "P0.00"
  }

  const onSubmit = async () => {
    setErrorMessage("")

    let result
    try {
      result = await unpark({
        variables: {
          args: {
            parkingSlotId: parseInt(parkingSlot.id),
            checkOutTime,
          },
        },
      })
    } catch (_) {
      setErrorMessage("Checkout failed. Please try again.")
      return
    }

    const response = result.data?.unpark
    if (!response || response.errorMessage) {
      setErrorMessage(response?.errorMessage ?? "Checkout failed. Please try again.")
      return
    }

    toast({
      title: "Checkout Success",
      description: `Vehicle with plate number ${
        response.vehicle.plateNumber
      } has successfully been checked out! Total fee paid is P${currencyFormat(
        response.vehicle.lastBillPaid
      )}.`,
      status: "success",
      duration: 9000,
      isClosable: true,
      position: "top",
    })

    onClose()

    if (fetchParkingSlots) {
      await fetchParkingSlots()
    }
  }

  if (!vehicle) return null

  return (
    <Modal isOpen={isOpen} onClose={onClose}>
      <ModalOverlay />
      <ModalContent>
        <Formik initialValues={{}} onSubmit={onSubmit}>
          {({ isSubmitting }) => (
            <Form>
              <ModalHeader>Checkout a Car</ModalHeader>
              <ModalCloseButton />
              <ModalBody>
                <Box>
                  <Text mb={1}>
                    Slot Type: <b>{ParkingType[parkingSlot.type]}</b>
                  </Text>
                  <Text mb={1}>
                    Plate Number: <b>{vehicle.plateNumber}</b>
                  </Text>
                  <Text mb={1}>
                    Last Check In Time:{" "}
                    <b>
                      {moment(vehicle.lastCheckInTime).format(
                        "MMM D, YYYY, h:mm A"
                      )}
                    </b>
                  </Text>
                  <Text mb={1}>Check Out Time:</Text>
                  <DatePicker
                    name="checkOutTime"
                    required
                    selected={checkOutTime}
                    minDate={moment(vehicle.lastCheckInTime).toDate()}
                    onChange={(date) => setCheckOutTime(date)}
                    showTimeSelect
                    dateFormat="MMM d, yyyy h:mm aa"
                    timeIntervals={1}
                    customInput={<CustomDateInput />}
                  />
                  <Text mt={1}>
                    Fee: <b>{getFeeDisplay()}</b>
                  </Text>
                </Box>
                {errorMessage.length ? (
                  <Alert status="error" mt={4}>
                    <AlertIcon />
                    {errorMessage}
                  </Alert>
                ) : null}
              </ModalBody>

              <ModalFooter>
                <Flex justifyContent="space-between" w="100%">
                  <Button
                    type="submit"
                    _hover={{ opacity: 0.8 }}
                    bg="#37b47e"
                    color="white"
                    isLoading={isSubmitting}
                  >
                    Checkout
                  </Button>
                  <Button colorScheme="blue" onClick={onClose}>
                    Close
                  </Button>
                </Flex>
              </ModalFooter>
            </Form>
          )}
        </Formik>
      </ModalContent>
    </Modal>
  )
}

export default UnparkModal
