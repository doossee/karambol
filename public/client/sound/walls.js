// How far the next front is on the left and on the right of the road, measured in the finished scenes: one letter for each of 320 equal parts of the lap,
// metres from the middle of the road in base 36, 'z' where nothing stands. up: parts under a bridge or an arch. soft: trees instead of walls, they give little back.
export const WALLS = {
  samarkand: {
    l: 'rrrrrfrrqrrfrrrrrrrrqrrrrqrrfgrrjrrrrrqrrrrrrgkhrrrrrfrrrrrrrrrrrrrrhgzzrjrqrrerrrrffzzzezzzzzzzzzdeffzglll' +
      'llllllmmmlllzzzzzznnnnnnmnnnnnzzzzzzzzzzzzzzzzzzzzznnnnnnzzzzzzzkkklllkzzzzzzzzzkkkhgllllonnmlllllllllzzzzz' +
      'zzzlzzzzzzzzllllzkkkkkkkkkklkkkkkkkzkkzzzzzzzzzzzzfezzzzzzzzzddzfghhhzzzzzzzzzzzzzzzfzzzzhzzzrqrqrrrrerrrr',
    r: 'zzzzllllllllzzzzzzeezzdddzzzefgzzzfdezzzzefzzzfzzghhgzhzzzeezzgzzzffeefefzfzzzzzzegzzzzzgggghgfgggzzddfhgfz' +
      'zzzezzikfzzennnnzznnnnooonnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnzzzzzzzzzzzllllzzzzzzzzllllggjzzzzzzkkkzzzzzzzkkzzz' +
      'zzkkkkkklllllzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzhiefffggghggfgzzgghhhfddggggggfhhhzzzzllllzzzzzzzzzz',
  },
  paris: {
    l: 'gglfgzzkkjzzgizggleezzkzhgkhzggzeezhhmedzhhkfgkffmeejhhkjlmfgkzkkeklefkfgzghkzkzzzghlkghedzhhzgzzeezzezeezz' +
      'zzzzqprrrrrrrrqrrzzpprrrrrrrrprrzoooooezzdzlkmppppppppphhpppppppppppppppohfgggqqqmooooooooozzzzzzzooooooooo' +
      'ooozooooooooooooonnnooooonooinnzonoppppppppgeegppppkkkkkkkkjlkkkkkkkkkkkkffkkkkmjjjjjjjjklkkkkkkkkkkzzzzfe',
    r: 'kkkkkkkkkkkkkllkkkkkkkkklkkkkzzzzzzddzzzzzzzezzddzzzzfklezzzzzgoppoponnnpppppoopppppqzzzdepooppfzzzzzzzzzzz' +
      'zzzzzzzzzzzzzzzzzzzzzzzzzzdzghoppppppppppooozzhloeoooooooooomoooezzzzzzzzzzzfzzzzzzzzzzzzzffeezzzzzzfzzzzzz' +
      'zzzzfzzzezzzzzzzzzzzzzzzzdfzzzzzzzezgzzzzzzzzjjjjjmkkkkkkkkkkkkkkkkkkkkkjffkkkkkkkkkkkkkkkkkkkkkkkkklkkkkk',
    up: [[83, 86], [151, 153]],
  },
  dubai: {
    l: 'zzzzzzzzzzzzzzxvvvuuvvvzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzuuuuuuuuuzzzzzzzzzzzzzzzzzz' +
      'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz' +
      'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzoooozzznzzzzznnonnzzzoonznnzzzzzzzzzzzzzzzzzzz',
    r: 'xxzzzxxxxxxxxxxxxxxwzzxxxxxxxxxxxxzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzxxxxzzxxxxxxxxxxxxxxxz' +
      'xxxxxxxxxxxxxzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz' +
      'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzrooooooooooooozooooozzqoooppzzzzzzzxxxxxxxxx',
  },
  tokyo: {
    l: 'iiiliiiiiiiiikzzzziiiijiiiiiiiiikiiiiiiiiiiiiiiiiiikiiiiiiiikiiijjijjjjjjjjjjjjjjjjjiiiiiiiiiiiiiiiiiiiiiii' +
      'kiiiiiiiiiikiiiiiiiikiiiiiiiiiiiiiiiiiiiiiijjjjjjjjjjjjjjjhhhhhhhhhhhhhhhhhhhhhhhzzhjjfnnhhhhiiiiiiiiikiiii' +
      'iiiiiiizzzzzzzzzzzzzzzzzzzziiiiiiiiiijjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjiiiiiiizzhiiiiziiiiiiiijiiiiii',
    r: 'jjjjjjjjjjjjmjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjszzzzzzzzzzzzzzzziiiijjjiijjjjjjjjijsssrrqrrr' +
      'qrrssstutsrrqqqqrooopppvzzzzzzzzzzzzjjjjjjjiiiiiiimiiiiiiihhhhhhhhhhzzzzqpozhhhhzzzzhhhiihhhjjjjjjijjjjjjjj' +
      'jjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjiiiliiiiiiiiizzzzzzzzzzzzzzuvziiiijiiiijjjjjjjlomlmmmjjjjjjjjjjjjjjj',
    up: [[12, 15], [186, 191]],
  },
  newyork: {
    l: 'mmzzmmmmmmmmmmmonnnnnnnnnnnonnnnnnmmmmmommmmimmmmmmmmlllzzmmmmmimkmnppppppppppppppppppppppoeommmmmmmmmmlmmm' +
      'mmmzzmmmmmmmmmmzzmmmmmmmmmmmmmmmmmozznnnnnnnnnnnnnnnnonnnnnnnnnnnnzoonnnnnnnnfonnnnnnnnnnknnnnnnnnnnnnnoooo' +
      'oooooooooopoonnnnnnnnnnnnnnnnnzzmmmmmmmnmmmlfzzzzzzzzzzzzzzzzzdzzzzzzzzzehgfzzzzzzzzzzzzzzzzzzzzzmmlmmmmmm',
    r: 'nnnnnnnnnnnnndhggnngzzezzzfkkoqedzgkonppedzzgtrllkgzdeffdfmhgzzzzffzfgzpfzjlzlzzzzzzooooooooojzzgnnnnnnnnnn' +
      'nnnnnnnnnnnnnnnnonnnmnnnninnnnfzzzjoooooooooooooooooooooooooooiijionnoooooooghzzmmmlzzzzdhzfdzzzzzzzzdzzdzz' +
      'zznnnnnnnnzznoooooooooeoofoodeonnnnnnnnmmnnnnnnnnennnnnnnnnnnnnnnnnnnnnzzlkkmmmmmmnnnnmnnnnnninnonnnnnnnnn',
    up: [[140, 142], [286, 290]],
  },
  alps: {
    l: 'pqjikjimohhjhghigkpgfiijjjhhnqqponponoppjjijjgffjjifghkjigiighigffhjkgmnhghhgffghhhlkghhgjkihhgfdfhoglmqvws' +
      'jpghfggjjklkizijhgghhmiroiikjljjghjlkihhihggjmjhgihkhffjkjfgiggggihjqrkjkkiiijizzzzzzzzzzzzzzzzzzzzzziilzgh' +
      'lmllknnmiilmmlhklkhigmjghjjkiiigljhhhikkjimnmjijjimhgijzzzzzzzffeggghlnlhhhikmlkgijhhhmmfgggiijkjzzzzzzkno',
    r: 'hkjoiggighgikkhfhmnqzzzzzzzongggllkjjjjhpzzzfiikihggghhjzqifiiikpikjqqhjlhhggijfgipkigiqpnloiholnppnhhpqkfe' +
      'fgiilkkomlpmhiijlkkmpkgfggedikghiiighggkzszohfgkkijiihhgzzzzzzzzzzzhgzzzzzzzzizzzzzzzzzzzgfzzzzzzzzzkigggef' +
      'higghizzzzzzzzzzzzzzzzzzzzsrjhhzzzzzzzzzihhkjlnkiiijljnzzzjghliizzzzzzzzzzzzzzhhmlmljmjhkjjistzzzzzzzzzzzz',
    soft: 0.35,
  },
  rio: {
    l: 'ppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppp' +
      'poihponniizzzzzzzzzzzzzzzzzzzzzzzzzzzqpppppjjjjjjjjjjjjjzzzzjkokkjjjjjjjjjjjzzzjjjjjjjjjjjjjmnoljjjljjjjjjj' +
      'jjkjjjjjjnnkkkkkkkkkkkkkkkkklmlkkkkkkkkkkkjzzzzjjjjjjjkkjkkkkmnljlnopppppppppppppppppppronnnnooppppppppppp',
    r: 'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzppppppppppoooop' +
      'pomkjkhksszzzzzzzzzzzzzzzzzzzzzzzzzzzzoooojjjjjjjjjjjljjjkkkjjkjjjkjjjjjjjjjlnoppjjjjjjjjzzzzhhjjjjjjjjjjjz' +
      'jjjjkjjzzjjjjjjjjkjkkjjjjjjzzzjjjjjkkkkkkkppnkklllkkkkkkkkkkknpppppppppppppppppppppppoozzzzzzzznnzqsrzzzzz',
    up: [[258, 260]],
  },
};
