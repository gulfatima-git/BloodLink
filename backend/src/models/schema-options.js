export function modelOptions(collection, privateFields = []) {
  return {
    collection,
    timestamps: true,
    toJSON: {
      transform(_document, result) {
        delete result.passwordHash;
        delete result.__v;
        for (const field of privateFields) delete result[field];
        return result;
      },
    },
  };
}
