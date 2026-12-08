FROM node:22-alpine

WORKDIR /usr/src/app/slotwise

COPY package.json yarn.lock ./

RUN yarn install --frozen-lockfile

EXPOSE 3000

CMD ["yarn", "dev"]
