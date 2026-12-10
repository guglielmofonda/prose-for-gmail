import Foundation

// One request per browser-launched process. No listening socket or disk cache.
final class NoRedirects: NSObject, URLSessionTaskDelegate {
    func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }
}
func readBytes(_ count: Int) throws -> Data {
    var buf = Data()
    while buf.count < count {
        guard let data = try FileHandle.standardInput.read(upToCount: count - buf.count), !data.isEmpty else { throw CocoaError(.fileReadCorruptFile) }
        buf.append(data)
    }
    return buf
}
func respond(_ obj: [String:Any]) {
    guard let data = try? JSONSerialization.data(withJSONObject: obj) else {return}
    var length = UInt32(data.count).littleEndian
    FileHandle.standardOutput.write(Data(bytes:&length,count:4))
    FileHandle.standardOutput.write(data)
}
func run() async throws -> [String:Any] {
    let count = Int(try readBytes(4).withUnsafeBytes { $0.loadUnaligned(as: UInt32.self).littleEndian })
    guard count > 0, count < 150000,
          let input = try JSONSerialization.jsonObject(with:readBytes(count)) as? [String:String],
          let action = input["action"], ["check","review"].contains(action),
          let key = input["key"], !key.isEmpty, key.utf8.count < 1024,
          key.utf8.allSatisfy({$0 >= 33 && $0 <= 126}) else { return ["error":"Check your Slashy API key.", "settings":true] }
    let check = action == "check"
    let path = check ? "models" : "chat/completions"
    var request = URLRequest(url: URL(string:"https://api.slashy.com/v1/" + path)!)
    request.timeoutInterval = check ? 15 : 90
    request.setValue("Bearer " + key, forHTTPHeaderField:"Authorization")
    if !check {
        guard let text = input["text"], !text.isEmpty, text.utf16.count <= 12000,
              let instructions = input["instructions"], instructions.count < 4096 else {return ["error":"Invalid draft length."]}
        request.httpMethod = "POST"
        request.setValue("application/json",forHTTPHeaderField:"Content-Type")
        request.httpBody = try JSONSerialization.data(withJSONObject:["model":"prose","messages":[["role":"system","content":instructions],["role":"user","content":text]]])
    }
    let config = URLSessionConfiguration.ephemeral
    config.httpCookieStorage = nil
    config.urlCache = nil
    let session = URLSession(configuration:config,delegate:NoRedirects(),delegateQueue:nil)
    defer {session.invalidateAndCancel()}
    let (data,response) = try await session.data(for:request)
    guard let http = response as? HTTPURLResponse else {return ["error":"Missing Slashy response."]}
    guard http.statusCode == 200 else {return ["status":http.statusCode]}
    guard let json = try JSONSerialization.jsonObject(with:data) as? [String:Any] else {return ["error":"Unexpected Slashy response."]}
    if check {
        let models = json["data"] as? [[String:Any]] ?? []
        if models.contains(where: {($0["id"] as? String) == "prose"}) {return ["ok":true]}
        return ["error":"Slashy did not list Prose for this account."]
    }
    guard let choices = json["choices"] as? [[String:Any]], let first = choices.first,
          first["finish_reason"] as? String == "stop", let message = first["message"] as? [String:Any],
          let result = message["content"] as? String, !result.trimmingCharacters(in:.whitespacesAndNewlines).isEmpty,
          result.utf16.count <= 24000 else {return ["error":"Slashy returned an incomplete review. Try a shorter draft."]}
    return ["result":result]
}
do {respond(try await run())}
catch let error as URLError where error.code == .timedOut {respond(["error":"Slashy timed out. Try again."])}
catch {respond(["error":"The Mac helper couldn’t complete the Slashy request. Check your connection."])}
