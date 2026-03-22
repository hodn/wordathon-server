// Looks up the word in the dictionary
// Returns definitions if the word is a noun (or other requirement)
const loadDictionary = async () => {
  const Fs = require('fs');
  const AutoDetectDecoderStream = require('autodetect-decoder-stream');
  const CsvReadableStream = require('csv-reader');

  let file = Fs.createReadStream('./utils/dictionary/wordnet_dictionary.csv')
    .pipe(new AutoDetectDecoderStream({ defaultEncoding: '1255' }));

  const dictionary = Object.create(null);

  return new Promise((resolve, reject) => {
    file
      .pipe(new CsvReadableStream())
      .on('data', function (row) {
        // row[0] = word, row[1] = definition
        if (!Array.isArray(dictionary[row[0]])) {
          dictionary[row[0]] = [];
        }
        dictionary[row[0]].push(row[1]);
      })
      .on('end', function () {
        resolve(dictionary);
      })
      .on('error', reject);
  });
}

const getDefinitions = async (dictionaryPromise, word) => {
  const dic = await dictionaryPromise;
  const definitions = dic[word];
  if (definitions) {
    return { word, definitions };
  }
  return null;
}

module.exports = {
  loadDictionary,
  getDefinitions
};