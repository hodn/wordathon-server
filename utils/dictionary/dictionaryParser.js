const fs = require('fs');
const readline = require('readline');
const path = require('path');

// Looks up the word in the dictionary
// Loads dictionary into memory using a lightweight map of word -> definition
const loadDictionary = async () => {
  const csvPath = path.resolve(__dirname, 'wordnet_dictionary.csv');
  const dictionary = Object.create(null);

  const fileStream = fs.createReadStream(csvPath, { encoding: 'utf8' });
  const rl = readline.createInterface({
    input: fileStream,
    crlfDelay: Infinity
  });

  for await (const line of rl) {
    const commaIndex = line.indexOf(',');
    if (commaIndex === -1) continue;

    const word = line.slice(0, commaIndex).trim();
    if (!word || dictionary[word]) continue; // keep first definition for memory efficiency

    let definition = line.slice(commaIndex + 1).trim();
    if (definition.startsWith('"') && definition.endsWith('"')) {
      definition = definition.slice(1, -1).replace(/""/g, '"');
    }
    dictionary[word] = definition;
  }

  return dictionary;
};

const getDefinitions = async (dictionaryPromise, word) => {
  const dic = await dictionaryPromise;
  const definition = dic[word];
  if (definition !== undefined) {
    return { word, definitions: [definition] };
  }
  return null;
};

module.exports = {
  loadDictionary,
  getDefinitions
};